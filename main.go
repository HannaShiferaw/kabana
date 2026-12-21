package main

import (
	"crypto/rand"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

type server struct {
	store    *Store
	mu       sync.Mutex
	sessions map[string]session
}

type session struct {
	username string
	role     string
	expires  time.Time
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	dataPath := os.Getenv("KABANA_DATA")
	if dataPath == "" {
		dataPath = "kabana-data.json"
	}
	store, err := OpenStore(dataPath)
	if err != nil {
		log.Fatal(err)
	}
	s := &server{store: store, sessions: map[string]session{}}
	log.Printf("Kabana Pharmaceuticals system running at http://localhost:%s", port)
	log.Printf("Database file: %s (keep it private, never commit it)", dataPath)
	log.Fatal(http.ListenAndServe(":"+port, s.routes()))
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"ok": true})
	})
	mux.HandleFunc("POST /api/login", s.login)
	mux.HandleFunc("POST /api/logout", s.requireAuth(s.logout))
	mux.HandleFunc("GET /api/me", s.requireAuth(s.me))
	mux.HandleFunc("GET /api/records", s.requireAuth(s.listRecords))
	mux.HandleFunc("POST /api/records", s.requireAdmin(s.createRecord))
	mux.HandleFunc("PUT /api/records/{id}", s.requireAdmin(s.updateRecord))
	mux.HandleFunc("DELETE /api/records/{id}", s.requireAdmin(s.deleteRecord))
	mux.HandleFunc("GET /api/dashboard", s.requireAuth(s.dashboard))
	mux.HandleFunc("POST /api/upload", s.requireAdmin(s.upload))
	mux.HandleFunc("GET /api/export.csv", s.requireAuth(s.exportCSV))
	mux.Handle("/", http.FileServer(http.Dir(".")))
	return mux
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func (s *server) currentUser(r *http.Request) (session, bool) {
	c, err := r.Cookie("kabana_session")
	if err != nil || c.Value == "" {
		return session{}, false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	sess, ok := s.sessions[c.Value]
	if !ok || time.Now().After(sess.expires) {
		delete(s.sessions, c.Value)
		return session{}, false
	}
	return sess, true
}

func (s *server) requireAuth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if _, ok := s.currentUser(r); !ok {
			writeErr(w, 401, "please log in first")
			return
		}
		next(w, r)
	}
}

func (s *server) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		sess, ok := s.currentUser(r)
		if !ok {
			writeErr(w, 401, "please log in first")
			return
		}
		if sess.role != "admin" {
			writeErr(w, 403, "viewers can look, but only admin can change records")
			return
		}
		next(w, r)
	}
}

func (s *server) login(w http.ResponseWriter, r *http.Request) {
	var in struct{ Username, Password string }
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeErr(w, 400, "bad login request")
		return
	}
	user, ok := s.store.User(strings.TrimSpace(in.Username))
	if !ok || !user.checkPassword(in.Password) {
		writeErr(w, 401, "wrong username or password")
		return
	}
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	token := hex.EncodeToString(b)
	s.mu.Lock()
	s.sessions[token] = session{username: user.Username, role: user.Role, expires: time.Now().Add(12 * time.Hour)}
	s.mu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "kabana_session", Value: token, Path: "/",
		HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: 12 * 60 * 60})
	writeJSON(w, 200, map[string]string{"username": user.Username, "role": user.Role})
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie("kabana_session"); err == nil {
		s.mu.Lock()
		delete(s.sessions, c.Value)
		s.mu.Unlock()
	}
	http.SetCookie(w, &http.Cookie{Name: "kabana_session", Value: "", Path: "/", HttpOnly: true, MaxAge: -1})
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *server) me(w http.ResponseWriter, r *http.Request) {
	sess, _ := s.currentUser(r)
	writeJSON(w, 200, map[string]any{"username": sess.username, "role": sess.role,
		"seeded_sample_data": s.store.Seeded()})
}

func (s *server) listRecords(w http.ResponseWriter, r *http.Request) {
	q := strings.ToLower(r.URL.Query().Get("q"))
	medicine := strings.ToLower(r.URL.Query().Get("medicine"))
	importer := strings.ToLower(r.URL.Query().Get("importer"))
	year := r.URL.Query().Get("year")
	records := filterScope(s.store.Records(), r.URL.Query().Get("scope"))
	out := []Record{}
	for _, rec := range records {
		if q != "" && !strings.Contains(strings.ToLower(rec.Medicine+" "+rec.Importer+" "+rec.Country), q) {
			continue
		}
		if medicine != "" && !strings.Contains(strings.ToLower(rec.Medicine), medicine) {
			continue
		}
		if importer != "" && !strings.Contains(strings.ToLower(rec.Importer), importer) {
			continue
		}
		if year != "" && strconv.Itoa(rec.Year) != year {
			continue
		}
		out = append(out, rec)
	}
	writeJSON(w, 200, out)
}

func decodeRecord(w http.ResponseWriter, r *http.Request) (Record, bool) {
	var rec Record
	if err := json.NewDecoder(r.Body).Decode(&rec); err != nil {
		writeErr(w, 400, "bad record data")
		return rec, false
	}
	return rec, true
}

func (s *server) createRecord(w http.ResponseWriter, r *http.Request) {
	rec, ok := decodeRecord(w, r)
	if !ok {
		return
	}
	saved, err := s.store.AddRecord(rec)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, saved)
}

func (s *server) updateRecord(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(r.PathValue("id"))
	rec, ok := decodeRecord(w, r)
	if !ok {
		return
	}
	saved, err := s.store.UpdateRecord(id, rec)
	if err != nil {
		code := 400
		if err.Error() == "record not found" {
			code = 404
		}
		writeErr(w, code, err.Error())
		return
	}
	writeJSON(w, 200, saved)
}

func (s *server) deleteRecord(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(r.PathValue("id"))
	if err := s.store.DeleteRecord(id); err != nil {
		writeErr(w, 404, err.Error())
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *server) dashboard(w http.ResponseWriter, r *http.Request) {
	scope := r.URL.Query().Get("scope")
	if scope != "kabana" {
		scope = "all"
	}
	writeJSON(w, 200, buildDashboard(s.store.Records(), scope, s.store.Seeded()))
}

func parseFloat(s string) float64 {
	v, _ := strconv.ParseFloat(strings.ReplaceAll(strings.TrimSpace(s), ",", ""), 64)
	return v
}

func parseCSVUpload(body []byte) ([]Record, error) {
	rows, err := csv.NewReader(strings.NewReader(string(body))).ReadAll()
	if err != nil {
		return nil, fmt.Errorf("could not read that CSV file: %w", err)
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("the CSV file needs a header row and at least one record")
	}
	head := map[string]int{}
	for i, h := range rows[0] {
		head[strings.ToLower(strings.TrimSpace(h))] = i
	}
	get := func(row []string, names ...string) string {
		for _, n := range names {
			if i, ok := head[n]; ok && i < len(row) {
				return strings.TrimSpace(row[i])
			}
		}
		return ""
	}
	out := []Record{}
	for _, row := range rows[1:] {
		if len(row) == 0 || strings.Join(row, "") == "" {
			continue
		}
		year, _ := strconv.Atoi(get(row, "year"))
		out = append(out, Record{
			Medicine: get(row, "medicine", "drug", "product"),
			Importer: get(row, "importer", "company"),
			Quantity: parseFloat(get(row, "quantity", "qty", "amount")),
			Unit:     get(row, "unit", "uom", "pack_unit"),
			Date:     get(row, "date"),
			Year:     year,
			Country:  get(row, "country", "supplier_country", "origin"),
			Cost:     parseFloat(get(row, "cost")),
			Sales:    parseFloat(get(row, "sales", "revenue")),
			Profit:   parseFloat(get(row, "profit")),
		})
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no records found in that file")
	}
	return out, nil
}

func parseJSONUpload(body []byte) ([]Record, error) {
	var list []Record
	if err := json.Unmarshal(body, &list); err == nil && len(list) > 0 {
		return list, nil
	}
	var wrapped struct {
		Records []Record `json:"records"`
		Data    []Record `json:"data"`
	}
	if err := json.Unmarshal(body, &wrapped); err != nil {
		return nil, fmt.Errorf("could not read that JSON file")
	}
	if len(wrapped.Records) > 0 {
		return wrapped.Records, nil
	}
	if len(wrapped.Data) > 0 {
		return wrapped.Data, nil
	}
	return nil, fmt.Errorf("no records found in that file")
}

func (s *server) upload(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 20<<20))
	if err != nil || len(body) == 0 {
		writeErr(w, 400, "choose a CSV or JSON file first")
		return
	}
	var records []Record
	if r.URL.Query().Get("format") == "json" {
		records, err = parseJSONUpload(body)
	} else {
		records, err = parseCSVUpload(body)
	}
	if err != nil {
		writeErr(w, 400, err.Error()+" — your current data was not changed")
		return
	}
	added, skipped, err := s.store.ImportRecords(records, r.URL.Query().Get("mode") == "replace")
	if err != nil {
		writeErr(w, 400, err.Error()+" — your current data was not changed")
		return
	}
	writeJSON(w, 200, map[string]int{"added": added, "skipped_duplicates": skipped})
}

func (s *server) exportCSV(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/csv")
	w.Header().Set("Content-Disposition", "attachment; filename=kabana-records-backup.csv")
	cw := csv.NewWriter(w)
	_ = cw.Write([]string{"medicine", "importer", "quantity", "unit", "date", "year", "country", "cost", "sales", "profit"})
	for _, rec := range s.store.Records() {
		_ = cw.Write([]string{rec.Medicine, rec.Importer, fmt.Sprint(rec.Quantity), rec.Unit,
			rec.Date, fmt.Sprint(rec.Year), rec.Country, fmt.Sprint(rec.Cost), fmt.Sprint(rec.Sales), fmt.Sprint(rec.Profit)})
	}
	cw.Flush()
}
