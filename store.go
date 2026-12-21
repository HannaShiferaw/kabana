package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Record is one import record. Profit is stored so uploads that only
// give profit (no sales) still work; when sales is given, profit is
// sales minus cost.
type Record struct {
	ID       int     `json:"id"`
	Medicine string  `json:"medicine"`
	Importer string  `json:"importer"`
	Quantity float64 `json:"quantity"`
	Unit     string  `json:"unit"`
	Date     string  `json:"date"` // YYYY-MM-DD
	Year     int     `json:"year"`
	Country  string  `json:"country"`
	Cost     float64 `json:"cost"`
	Sales    float64 `json:"sales"`
	Profit   float64 `json:"profit"`
}

func (r *Record) normalise() error {
	r.Medicine = strings.TrimSpace(r.Medicine)
	r.Importer = strings.TrimSpace(r.Importer)
	r.Unit = strings.TrimSpace(r.Unit)
	r.Country = strings.TrimSpace(r.Country)
	r.Date = strings.TrimSpace(r.Date)
	if r.Medicine == "" {
		return errors.New("medicine is required")
	}
	if r.Importer == "" {
		return errors.New("importer is required")
	}
	if r.Quantity <= 0 {
		return errors.New("quantity must be more than zero")
	}
	if r.Unit == "" {
		r.Unit = "units"
	}
	if r.Date == "" && r.Year > 0 {
		r.Date = fmt.Sprintf("%04d-01-01", r.Year)
	}
	t, err := time.Parse("2006-01-02", r.Date)
	if err != nil {
		return errors.New("date must look like 2026-01-31")
	}
	r.Year = t.Year()
	if r.Cost < 0 || r.Sales < 0 {
		return errors.New("cost and sales cannot be negative")
	}
	if r.Sales > 0 {
		r.Profit = r.Sales - r.Cost
	}
	return nil
}

func (r Record) dedupKey() string {
	return strings.ToLower(fmt.Sprintf("%s|%s|%g|%s|%s|%s|%g|%g|%g",
		r.Medicine, r.Importer, r.Quantity, r.Unit, r.Date, r.Country, r.Cost, r.Sales, r.Profit))
}

type User struct {
	Username string `json:"username"`
	Salt     string `json:"salt"`
	Hash     string `json:"hash"`
	Role     string `json:"role"` // admin or viewer
}

// hashPassword is a salted, iterated SHA-256 hash (standard library
// only, so no extra install is needed; no extra install). Plain passwords are never stored.
func hashPassword(salt, password string) string {
	h := sha256.Sum256([]byte(salt + ":" + password))
	for i := 0; i < 100000; i++ {
		h = sha256.Sum256(h[:])
	}
	return hex.EncodeToString(h[:])
}

func newUser(username, password, role string) User {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	salt := hex.EncodeToString(b)
	return User{Username: username, Salt: salt, Hash: hashPassword(salt, password), Role: role}
}

func (u User) checkPassword(password string) bool {
	got := hashPassword(u.Salt, password)
	return subtle.ConstantTimeCompare([]byte(got), []byte(u.Hash)) == 1
}

type database struct {
	Users   []User   `json:"users"`
	Records []Record `json:"records"`
	NextID  int      `json:"next_id"`
	Seeded  bool     `json:"seeded_sample_data"`
}

// Store is the database layer. Today it is one JSON file on disk,
// written atomically (temp file + rename) so a crash cannot half-write
// it. The rest of the program only talks to Store methods, so this can
// move to SQLite or Postgres later without changing the API or UI.
type Store struct {
	mu   sync.Mutex
	path string
	db   database
}

func OpenStore(path string) (*Store, error) {
	s := &Store{path: path}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		s.db = seedDatabase()
		if err := s.saveLocked(); err != nil {
			return nil, err
		}
		return s, nil
	}
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(data, &s.db); err != nil {
		return nil, fmt.Errorf("database file %s is damaged: %w", path, err)
	}
	if s.db.NextID < 1 {
		s.db.NextID = 1
		for _, r := range s.db.Records {
			if r.ID >= s.db.NextID {
				s.db.NextID = r.ID + 1
			}
		}
	}
	return s, nil
}

func (s *Store) saveLocked() error {
	data, err := json.MarshalIndent(s.db, "", "  ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}

func (s *Store) User(username string) (User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, u := range s.db.Users {
		if strings.EqualFold(u.Username, username) {
			return u, true
		}
	}
	return User{}, false
}

func (s *Store) Seeded() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.db.Seeded
}

func (s *Store) Records() []Record {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Record, len(s.db.Records))
	copy(out, s.db.Records)
	sort.Slice(out, func(i, j int) bool {
		if out[i].Date != out[j].Date {
			return out[i].Date > out[j].Date
		}
		return out[i].ID > out[j].ID
	})
	return out
}

func (s *Store) AddRecord(r Record) (Record, error) {
	if err := r.normalise(); err != nil {
		return Record{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	r.ID = s.db.NextID
	s.db.NextID++
	s.db.Records = append(s.db.Records, r)
	if err := s.saveLocked(); err != nil {
		return Record{}, err
	}
	return r, nil
}

func (s *Store) UpdateRecord(id int, r Record) (Record, error) {
	if err := r.normalise(); err != nil {
		return Record{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.db.Records {
		if s.db.Records[i].ID == id {
			r.ID = id
			s.db.Records[i] = r
			if err := s.saveLocked(); err != nil {
				return Record{}, err
			}
			return r, nil
		}
	}
	return Record{}, errors.New("record not found")
}

func (s *Store) DeleteRecord(id int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.db.Records {
		if s.db.Records[i].ID == id {
			s.db.Records = append(s.db.Records[:i], s.db.Records[i+1:]...)
			return s.saveLocked()
		}
	}
	return errors.New("record not found")
}

// ImportRecords validates everything first; on any error nothing changes,
// so a bad upload file keeps the current data.
func (s *Store) ImportRecords(in []Record, replace bool) (added, skipped int, err error) {
	for i := range in {
		if e := in[i].normalise(); e != nil {
			return 0, 0, fmt.Errorf("record %d: %w", i+1, e)
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	seen := map[string]bool{}
	if !replace {
		for _, r := range s.db.Records {
			seen[r.dedupKey()] = true
		}
	} else {
		s.db.Records = nil
		s.db.Seeded = false
	}
	for _, r := range in {
		if seen[r.dedupKey()] {
			skipped++
			continue
		}
		seen[r.dedupKey()] = true
		r.ID = s.db.NextID
		s.db.NextID++
		s.db.Records = append(s.db.Records, r)
		added++
	}
	if err := s.saveLocked(); err != nil {
		return 0, 0, err
	}
	return added, skipped, nil
}

func seedDatabase() database {
	db := database{
		Seeded: true,
		NextID: 1,
		Users: []User{
			newUser("admin", "admin123", "admin"),
			newUser("viewer", "viewer123", "viewer"),
		},
	}
	// Clearly-labelled SAMPLE data only. Other importer names are made up.
	type seed struct {
		medicine, importer, country string
		qty                         [3]float64 // 2024, 2025, 2026
		costPer, marginPct          float64
	}
	seeds := []seed{
		{"Paracetamol 500mg", "Kabana Pharmaceuticals", "India", [3]float64{90000, 110000, 130000}, 2.0, 23},
		{"Paracetamol 500mg", "Sample Importer A", "India", [3]float64{150000, 160000, 175000}, 2.0, 0},
		{"Metformin 850mg", "Kabana Pharmaceuticals", "India", [3]float64{30000, 45000, 65000}, 3.0, 31},
		{"Metformin 850mg", "Sample Importer B", "China", [3]float64{80000, 100000, 140000}, 3.0, 0},
		{"Amoxicillin 500mg", "Kabana Pharmaceuticals", "India", [3]float64{40000, 42000, 46000}, 4.0, 18},
		{"Amoxicillin 500mg", "Sample Importer C", "Turkey", [3]float64{70000, 72000, 76000}, 4.0, 0},
		{"Omeprazole 20mg", "Kabana Pharmaceuticals", "India", [3]float64{20000, 26000, 34000}, 2.5, 27},
		{"Cetirizine 10mg", "Sample Importer A", "China", [3]float64{50000, 48000, 46000}, 1.5, 0},
		{"Ibuprofen 400mg", "Kabana Pharmaceuticals", "India", [3]float64{25000, 28000, 30000}, 2.2, 15},
		{"Vitamin C 500mg", "Sample Importer D", "China", [3]float64{60000, 58000, 55000}, 1.2, 0},
	}
	years := [3]int{2024, 2025, 2026}
	for _, sd := range seeds {
		for i, y := range years {
			qty := sd.qty[i]
			cost := qty * sd.costPer
			sales := 0.0
			if sd.marginPct > 0 {
				sales = cost / (1 - sd.marginPct/100)
			}
			r := Record{
				ID: db.NextID, Medicine: sd.medicine, Importer: sd.importer,
				Quantity: qty, Unit: "units", Date: fmt.Sprintf("%d-06-15", y),
				Year: y, Country: sd.country, Cost: cost, Sales: sales,
			}
			_ = r.normalise()
			r.ID = db.NextID
			db.NextID++
			db.Records = append(db.Records, r)
		}
	}
	return db
}
