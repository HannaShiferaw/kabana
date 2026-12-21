package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

func isKabana(importer string) bool {
	return strings.Contains(strings.ToLower(importer), "kabana")
}

func filterScope(records []Record, scope string) []Record {
	if scope != "kabana" {
		return records
	}
	out := []Record{}
	for _, r := range records {
		if isKabana(r.Importer) {
			out = append(out, r)
		}
	}
	return out
}

type MedicineStat struct {
	Medicine    string   `json:"medicine"`
	Quantity    float64  `json:"quantity"`
	Profit      float64  `json:"profit"`
	Sales       float64  `json:"sales"`
	MarginPct   float64  `json:"margin_pct"`
	GrowthPct   float64  `json:"growth_pct"` // latest year vs year before, quantity
	LatestYear  int      `json:"latest_year"`
	LatestQty   float64  `json:"latest_qty"`
	PrevQty     float64  `json:"prev_qty"`
	KabanaQty   float64  `json:"kabana_qty"`
	KabanaShare float64  `json:"kabana_share_pct"`
	Score       float64  `json:"score"`
	Reasons     []string `json:"reasons,omitempty"`
}

func medicineStats(records []Record) []MedicineStat {
	byMed := map[string]*MedicineStat{}
	byYear := map[string]map[int]float64{}
	latest := 0
	for _, r := range records {
		st, ok := byMed[r.Medicine]
		if !ok {
			st = &MedicineStat{Medicine: r.Medicine}
			byMed[r.Medicine] = st
			byYear[r.Medicine] = map[int]float64{}
		}
		st.Quantity += r.Quantity
		st.Profit += r.Profit
		st.Sales += r.Sales
		byYear[r.Medicine][r.Year] += r.Quantity
		if isKabana(r.Importer) {
			st.KabanaQty += r.Quantity
		}
		if r.Year > latest {
			latest = r.Year
		}
	}
	maxQty := 0.0
	for _, st := range byMed {
		if st.Quantity > maxQty {
			maxQty = st.Quantity
		}
	}
	out := []MedicineStat{}
	for _, st := range byMed {
		st.LatestYear = latest
		st.LatestQty = byYear[st.Medicine][latest]
		st.PrevQty = byYear[st.Medicine][latest-1]
		if st.PrevQty > 0 {
			st.GrowthPct = (st.LatestQty - st.PrevQty) / st.PrevQty * 100
		}
		if st.Sales > 0 {
			st.MarginPct = st.Profit / st.Sales * 100
		}
		if st.Quantity > 0 {
			st.KabanaShare = st.KabanaQty / st.Quantity * 100
		}
		st.Score, st.Reasons = suggestionScore(*st, maxQty)
		out = append(out, *st)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Quantity > out[j].Quantity })
	return out
}

// suggestionScore is out of 100: demand growth 40, margin 35, market
// size (quantity vs the biggest medicine) 25. Each part is clamped so
// one extreme number cannot take the whole score.
func suggestionScore(st MedicineStat, maxQty float64) (float64, []string) {
	clamp := func(v, lo, hi float64) float64 { return math.Max(lo, math.Min(hi, v)) }
	growthPart := clamp((st.GrowthPct+20)/80, 0, 1) * 40
	marginPart := clamp(st.MarginPct/40, 0, 1) * 35
	sizePart := 0.0
	if maxQty > 0 {
		sizePart = clamp(st.Quantity/maxQty, 0, 1) * 25
	}
	score := math.Round((growthPart+marginPart+sizePart)*10) / 10
	reasons := []string{
		fmt.Sprintf("Demand growth %.1f%% in %d", st.GrowthPct, st.LatestYear),
		fmt.Sprintf("Margin %.1f%%", st.MarginPct),
		fmt.Sprintf("Kabana share %.1f%% of this medicine", st.KabanaShare),
	}
	return score, reasons
}

type Dashboard struct {
	Scope          string          `json:"scope"`
	Seeded         bool            `json:"seeded_sample_data"`
	Records        int             `json:"records"`
	Medicines      int             `json:"medicines"`
	Importers      int             `json:"importers"`
	TotalQuantity  float64         `json:"total_quantity"`
	TotalProfit    float64         `json:"total_profit"`
	MostImported   *MedicineStat   `json:"most_imported,omitempty"`
	MostProfitable *MedicineStat   `json:"most_profitable,omitempty"`
	Suggestion     *MedicineStat   `json:"suggestion,omitempty"`
	ByMedicine     []MedicineStat  `json:"by_medicine"`
	QuantityByYear map[int]float64 `json:"quantity_by_year"`
}

func buildDashboard(all []Record, scope string, seeded bool) Dashboard {
	scoped := filterScope(all, scope)
	stats := medicineStats(all) // suggestion/share need the whole market
	meds := map[string]bool{}
	imps := map[string]bool{}
	d := Dashboard{Scope: scope, Seeded: seeded, Records: len(scoped),
		ByMedicine: medicineStats(scoped), QuantityByYear: map[int]float64{}}
	for _, r := range scoped {
		meds[r.Medicine] = true
		imps[r.Importer] = true
		d.TotalQuantity += r.Quantity
		d.TotalProfit += r.Profit
		d.QuantityByYear[r.Year] += r.Quantity
	}
	d.Medicines = len(meds)
	d.Importers = len(imps)
	if len(d.ByMedicine) > 0 {
		m := d.ByMedicine[0]
		d.MostImported = &m
		best := d.ByMedicine[0]
		for _, st := range d.ByMedicine {
			if st.Profit > best.Profit {
				best = st
			}
		}
		d.MostProfitable = &best
	}
	if len(stats) > 0 {
		best := stats[0]
		for _, st := range stats {
			if st.Score > best.Score {
				best = st
			}
		}
		d.Suggestion = &best
	}
	return d
}
