package dashboard

import (
	"testing"
	"time"

	"github.com/sonixxks/Mentor/backend/internal/platform/postgres/pgtest"
)

func TestDashboardQueries(t *testing.T) {
	pool := pgtest.Pool(t)
	fx := pgtest.NewFixtures(t, pool)
	mentor := fx.Mentor("Иван", "Тест", pgtest.MentorOpts{MaxStudents: 3})
	student := fx.Student("Анна", "Тест")
	ws := fx.Workspace(student, mentor, "active")
	fx.Exec("INSERT INTO meetings(workspace_id,start_time) VALUES($1,now()-interval '1 hour')", ws)
	var stats struct {
		Active   int `json:"active_students"`
		Free     int `json:"free_slots"`
		Meetings int `json:"meetings_this_month"`
	}
	if err := pool.QueryRow(t.Context(), statsSQL, mentor).Scan(&stats); err != nil || stats.Active != 1 || stats.Free != 2 || stats.Meetings != 1 {
		t.Fatal(stats, err)
	}
	var cal struct {
		Meetings []map[string]any `json:"meetings"`
		Partners []map[string]any `json:"partners_availability"`
	}
	if err := pool.QueryRow(t.Context(), calendarSQL, student, time.Now().Add(-24*time.Hour), time.Now()).Scan(&cal); err != nil || len(cal.Meetings) != 1 || len(cal.Partners) != 1 {
		t.Fatal(cal, err)
	}
}
