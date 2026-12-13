package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sonixxks/Mentor/backend/internal/account"
	"github.com/sonixxks/Mentor/backend/internal/admin"
	"github.com/sonixxks/Mentor/backend/internal/auth"
	"github.com/sonixxks/Mentor/backend/internal/catalog"
	"github.com/sonixxks/Mentor/backend/internal/chat"
	"github.com/sonixxks/Mentor/backend/internal/config"
	"github.com/sonixxks/Mentor/backend/internal/curator"
	"github.com/sonixxks/Mentor/backend/internal/dashboard"
	"github.com/sonixxks/Mentor/backend/internal/matching"
	"github.com/sonixxks/Mentor/backend/internal/notifications"
	"github.com/sonixxks/Mentor/backend/internal/platform/mailer"
	"github.com/sonixxks/Mentor/backend/internal/platform/memory"
	"github.com/sonixxks/Mentor/backend/internal/platform/postgres"
	"github.com/sonixxks/Mentor/backend/internal/platform/storage"
	"github.com/sonixxks/Mentor/backend/internal/platform/validation"
	"github.com/sonixxks/Mentor/backend/internal/platform/yandex"
	"github.com/sonixxks/Mentor/backend/internal/profile"
	"github.com/sonixxks/Mentor/backend/internal/profile/profilehttp"
	"github.com/sonixxks/Mentor/backend/internal/profile/settings"
	"github.com/sonixxks/Mentor/backend/internal/requests"
	"github.com/sonixxks/Mentor/backend/internal/tasks"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/middleware"
	"github.com/sonixxks/Mentor/backend/internal/transport/rest/statusroutes"
	"github.com/sonixxks/Mentor/backend/internal/user"
	"github.com/sonixxks/Mentor/backend/internal/workspaces"
)

func Run(ctx context.Context, lg *slog.Logger, cfg *config.Config) error {
	lg.Info("Starting Mentor backend...",
		"env", cfg.App.Env,
	)

	poolCfg := postgres.PoolConfig{
		MaxConns:   cfg.DB.MaxConns,
		ConnString: cfg.DB.DSN(),
	}

	pool, err := postgres.CreatePool(ctx, poolCfg)
	if err != nil {
		return fmt.Errorf("create postgres pool: %w", err)
	}
	defer pool.Close()

	lg.Info("Database connected",
		"host", pool.Config().ConnConfig.Host,
		"port", pool.Config().ConnConfig.Port,
	)

	router, err := newRouter(pool, lg, cfg)
	if err != nil {
		return err
	}

	srv := rest.BuildServer(cfg.App.Host, strconv.Itoa(cfg.App.Port), router)

	serverErr := make(chan error, 1)

	go func() {
		lg.Info("Server starting on...",
			"address", srv.Addr,
		)
		if serveErr := srv.ListenAndServe(); serveErr != nil {
			if !errors.Is(serveErr, http.ErrServerClosed) {
				serverErr <- serveErr
			}
		}
	}()

	select {
	case err := <-serverErr:
		return fmt.Errorf("server failed: %w", err)
	case <-ctx.Done():
		lg.Info("shutdown signal received")
	}

	// Отдельный контекст ограничивает время на завершение работы
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("graceful shutdown failed: %w", err)
	}

	lg.Info("server stopped gracefully")

	return nil
}

func newRouter(pool *pgxpool.Pool, lg *slog.Logger, cfg *config.Config) (*http.ServeMux, error) {
	tokenManager, err := auth.NewTokenManager(cfg.JWT.Secret, cfg.JWT.AccessTTL, cfg.JWT.Issuer)
	if err != nil {
		return nil, fmt.Errorf("create token manager: %w", err)
	}
	hasher, err := auth.NewDefaultPasswordHasher()
	if err != nil {
		return nil, fmt.Errorf("create password hasher: %w", err)
	}
	files, err := storage.NewLocal(cfg.Uploads.Dir, cfg.Uploads.BaseURL)
	if err != nil {
		return nil, fmt.Errorf("create uploads storage: %w", err)
	}

	transactionManager := postgres.NewTransactionManager(pool)
	var sender mailer.Sender = mailer.NewLogMailer(lg)
	if cfg.SMTP.Host != "" {
		sender, err = mailer.NewSMTP(cfg.SMTP)
		if err != nil {
			return nil, err
		}
	}

	// Репозитории
	userRepo := user.NewRepository(transactionManager)
	profileRepo := profile.NewRepository(transactionManager)
	taskRepo := tasks.NewRepository(transactionManager)
	requestRepo := requests.NewPostgresRepository(pool)
	catalogRepo := catalog.NewPostgresRepository(pool)
	curatorRepo := curator.NewPostgresRepository(pool)
	chatRepo := chat.NewPostgresRepository(pool)
	workspaceRepo := workspaces.NewRepository(pool)
	matcher := matching.NewRepository(pool)

	// Вход через Яндекс включается, только если заданы ключи приложения.
	var yandexAuth auth.YandexAuthenticator
	if cfg.Yandex.ClientID != "" {
		yandexAuth = yandex.New(cfg.Yandex.ClientID, cfg.Yandex.ClientSecret, "", "")
	}

	// Сервисы
	refreshTokens := memory.NewRefreshTokenStore()
	passwordService := account.NewPasswordService(userRepo, hasher, refreshTokens, transactionManager)
	authService := auth.NewService(auth.ServiceDeps{
		Users:            userRepo,
		Profiles:         profileRepo,
		Transactions:     transactionManager,
		Tokens:           tokenManager,
		Hasher:           hasher,
		Codes:            auth.RandomCodeGenerator{},
		RefreshTokens:    refreshTokens,
		Registrations:    memory.NewRegistrationStore(),
		ResendLimiter:    memory.NewResendLimiter(),
		PasswordResets:   memory.NewPasswordResetStore(),
		Mailer:           sender,
		ResetMailer:      sender,
		Invitations:      memory.NewInvitationStore(),
		InvitationMailer: sender,
		Yandex:           yandexAuth,
		YandexUsers:      userRepo,
	}, auth.Settings{
		Invitation: auth.InvitationSettings{TTL: cfg.Invitation.TTL, LinkBase: cfg.Invitation.LinkBase},
		CodeSettings: auth.CodeSettings{
			TTL:            cfg.ConfirmationCode.ExpiresInSeconds,
			ResendInterval: cfg.ConfirmationCode.ResendAfterSeconds,
			MaxAttempts:    cfg.ConfirmationCode.MaxAttempts,
			HashSecret:     []byte(cfg.ConfirmationCode.OTPSecret),
		},
		RefreshTokenSettings: auth.RefreshTokenSettings{
			RefreshTTL:         cfg.RefreshTokens.RefreshTTL,
			RefreshRememberTTL: cfg.RefreshTokens.RefreshRememberTTL,
		},
	})
	profileService := profile.NewService(profileRepo, files)
	requestService := requests.NewService(requestRepo, matcher)
	catalogService := catalog.NewService(catalogRepo, matcher)
	curatorService := curator.NewService(curatorRepo)
	chatService := chat.NewService(chatRepo)
	workspaceService := workspaces.NewService(workspaceRepo)
	taskService := tasks.NewService(taskRepo, transactionManager)

	// HTTP-обработчики
	validate := validation.NewValidator()
	authMiddleware := middleware.NewAuth(tokenManager)
	handlers := []rest.ServiceHandler{
		admin.NewHandler(authService, admin.NewUsersRepository(pool), validate, authMiddleware, lg),
		auth.NewHandler(validate, lg, authService),
		account.NewHandler(userRepo, passwordService, authMiddleware, lg),
		account.NewEmailHandler(pool, authMiddleware, cfg.ConfirmationCode, hasher, sender),
		profilehttp.NewHandler(profileService, authMiddleware, lg),
		requests.NewHandler(requestService, authMiddleware, lg),
		catalog.NewHandler(catalogService, authMiddleware, lg),
		curator.NewHandler(curatorService, authMiddleware, lg),
		chat.NewHandler(chatService, authMiddleware, lg),
		workspaces.NewHandler(workspaceService, authMiddleware, lg),
		workspaces.NewMaterialHandler(pool, files, authMiddleware),
		dashboard.NewHandler(pool, authMiddleware),
		notifications.NewHandler(pool, authMiddleware),
		settings.NewHandler(pool, files, authMiddleware),
		tasks.NewHandler(taskService, authMiddleware, lg),
	}

	router := rest.NewRouter(handlers, "v1")
	healthDB := statusroutes.DBHealthHandler{DBH: pool}
	router.HandleFunc("GET /health", healthDB.Check)
	router.Handle("GET /uploads/", files.Handler("/uploads/"))
	return router, nil
}
