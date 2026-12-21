package main

import (
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func testServer(t *testing.T) (*server, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "data.json")
	store, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	return &server{store: store, sessions: map[string]session{}}, path
}

func loginCookie(t *testing.T, s *server, user, pass string) *http.Cookie {
	t.Helper()
	body := strings.NewReader(`{"username":"` + user + `","password":"` + pass + `"}`)
	req := httptest.NewRequest("POST", "/api/login", body)
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("login %s: got %d %s", user, rec.Code, rec.Body)
	}
	for _, c := range rec.Result().Cookies() {
		if c.Name == "kabana_session" {
			return c
		}
	}
	t.Fatal("no session cookie")
	return nil
}

func doReq(s *server, method, url, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, url, strings.NewReader(body))
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	s.routes().ServeHTTP(rec, req)
	return rec
}

func TestLoginAndAuthRefusal(t *testing.T) {
	s, _ := testServer(t)
	if rec := doReq(s, "GET", "/api/records", "", nil); rec.Code != 401 {
		t.Fatalf("unauthenticated: want 401 got %d", rec.Code)
	}
	if rec := doReq(s, "POST", "/api/login", `{"username":"admin","password":"wrong"}`, nil); rec.Code != 401 {
		t.Fatalf("wrong password: want 401 got %d", rec.Code)
	}
	admin := loginCookie(t, s, "admin", "admin123")
	if rec := doReq(s, "GET", "/api/records", "", admin); rec.Code != 200 {
		t.Fatalf("admin records: want 200 got %d", rec.Code)
	}
	viewer := loginCookie(t, s, "viewer", "viewer123")
	rec := doReq(s, "DELETE", "/api/records/1", "", viewer)
	if rec.Code != 403 {
		t.Fatalf("viewer delete: want 403 got %d", rec.Code)
	}
}

func TestRecordCRUDAndPersistence(t *testing.T) {
	s, path := testServer(t)
	admin := loginCookie(t, s, "admin", "admin123")
	rec := doReq(s, "POST", "/api/records",
		`{"medicine":"TestMed 10mg","importer":"Kabana Pharmaceuticals","quantity":100,"unit":"units","date":"2026-02-01","country":"India","cost":200,"sales":300}`, admin)
	if rec.Code != 201 {
		t.Fatalf("create: %d %s", rec.Code, rec.Body)
	}
	var saved Record
	if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil {
		t.Fatal(err)
	}
	if saved.Profit != 100 || saved.Year != 2026 {
		t.Fatalf("profit/year wrong: %+v", saved)
	}
	// Reopen the database file: the record must survive a restart.
	store2, err := OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, r := range store2.Records() {
		if r.Medicine == "TestMed 10mg" && r.Profit == 100 {
			found = true
		}
	}
	if !found {
		t.Fatal("record did not survive reload")
	}
	if rec := doReq(s, "DELETE", "/api/records/"+strconv.Itoa(saved.ID), "", admin); rec.Code != 200 {
		t.Fatalf("delete: %d", rec.Code)
	}
}

func TestUploadDedupAndBadFile(t *testing.T) {
	s, _ := testServer(t)
	admin := loginCookie(t, s, "admin", "admin123")
	csvData := "medicine,importer,quantity,unit,date,country,cost,sales\n" +
		"UploadMed,Kabana Pharmaceuticals,50,units,2026-03-01,India,100,160\n"
	rec := doReq(s, "POST", "/api/upload?format=csv&mode=add", csvData, admin)
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"added":1`) {
		t.Fatalf("upload: %d %s", rec.Code, rec.Body)
	}
	rec = doReq(s, "POST", "/api/upload?format=csv&mode=add", csvData, admin)
	if !strings.Contains(rec.Body.String(), `"skipped_duplicates":1`) {
		t.Fatalf("dedup: %s", rec.Body)
	}
	before := len(s.store.Records())
	rec = doReq(s, "POST", "/api/upload?format=csv&mode=replace",
		"medicine,importer,quantity,date\n,NoMed,10,2026-01-01\n", admin)
	if rec.Code != 400 {
		t.Fatalf("bad file: want 400 got %d", rec.Code)
	}
	if len(s.store.Records()) != before {
		t.Fatal("bad file changed current data")
	}
	jsonData := `[{"medicine":"JsonMed","importer":"Sample Importer A","quantity":10,"date":"2026-01-05"}]`
	rec = doReq(s, "POST", "/api/upload?format=json&mode=add", jsonData, admin)
	if rec.Code != 200 {
		t.Fatalf("json upload: %d %s", rec.Code, rec.Body)
	}
}

func TestAnalysisMathsHandChecked(t *testing.T) {
	records := []Record{
		{Medicine: "A", Importer: "Kabana Pharmaceuticals", Quantity: 100, Date: "2025-01-01", Year: 2025, Cost: 200, Sales: 300, Profit: 100},
		{Medicine: "A", Importer: "Kabana Pharmaceuticals", Quantity: 150, Date: "2026-01-01", Year: 2026, Cost: 300, Sales: 450, Profit: 150},
		{Medicine: "B", Importer: "Sample Importer A", Quantity: 500, Date: "2026-01-01", Year: 2026},
	}
	d := buildDashboard(records, "all", false)
	if d.TotalQuantity != 750 || d.TotalProfit != 250 {
		t.Fatalf("totals: qty %v profit %v", d.TotalQuantity, d.TotalProfit)
	}
	var a MedicineStat
	for _, st := range d.ByMedicine {
		if st.Medicine == "A" {
			a = st
		}
	}
	// Growth (150-100)/100 = 50%. Margin 250/750 = 33.333%.
	if math.Abs(a.GrowthPct-50) > 0.001 {
		t.Fatalf("growth: %v", a.GrowthPct)
	}
	if math.Abs(a.MarginPct-33.333) > 0.01 {
		t.Fatalf("margin: %v", a.MarginPct)
	}
	// Score A: growth (50+20)/80*40=35, margin 33.333/40*35=29.167,
	// size 250/500*25=12.5, total 76.7.
	if math.Abs(a.Score-76.7) > 0.05 {
		t.Fatalf("score: %v", a.Score)
	}
	kabana := buildDashboard(records, "kabana", false)
	if kabana.Records != 2 || kabana.TotalQuantity != 250 {
		t.Fatalf("kabana scope: %+v", kabana)
	}
}
