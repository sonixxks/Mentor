package workspaces

import "errors"

var (
	ErrForbidden = errors.New("доступ к пространству пары запрещён")
	ErrNotFound  = errors.New("пространство пары не найдено")
)
