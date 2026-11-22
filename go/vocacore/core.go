// Package vocacore is the Go port of the Voca core. It must behave exactly like the TypeScript reference (tests/vectors.json).
package vocacore

import (
	"encoding/json"
	"math"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

type Tok struct {
	W, LW      string
	Start, End int
}
type Edit struct {
	Start int    `json:"start"`
	End   int    `json:"end"`
	Wrong string `json:"wrong"`
	Right string `json:"right"`
	Why   string `json:"why"`
	a     int
}
type Hit struct {
	Start  int      `json:"start"`
	End    int      `json:"end"`
	Used   string   `json:"used"`
	Better []string `json:"better"`
}
type Check struct {
	Corrected string `json:"corrected"`
	Edits     []Edit `json:"edits"`
	Upgrades  []Hit  `json:"upgrades"`
	Upgraded  string `json:"upgraded"`
}
type Wrong struct {
	I     int    `json:"i"`
	Word  string `json:"word"`
	Heard string `json:"heard"`
	Kind  string `json:"kind"`
}
type Score struct {
	Read  int     `json:"read"`
	Good  int     `json:"good"`
	Pct   int     `json:"pct"`
	Words int     `json:"words"`
	Wrong []Wrong `json:"wrong"`
}

type dataT struct {
	Int         []string            `json:"int"`
	AdjUp       map[string][]string `json:"adjUp"`
	PhraseUp    []json.RawMessage   `json:"phraseUp"`
	WordUp      map[string][]string `json:"wordUp"`
	FixedNext   []string            `json:"fixedNext"`
	FixedPrev   []string            `json:"fixedPrev"`
	CapWords    []string            `json:"capWords"`
	IrregPast   map[string]string   `json:"irregPast"`
	RegPast     map[string]string   `json:"regPast"`
	PastToBase  map[string]string   `json:"pastToBase"`
	Third       map[string]string   `json:"third"`
	ThirdToBase map[string]string   `json:"thirdToBase"`
	Aux         []string            `json:"aux"`
	Subjects    []string            `json:"subjects"`
	PastWords   []string            `json:"pastWords"`
	LastWords   []string            `json:"lastWords"`
	Mass        map[string]string   `json:"mass"`
	ErrPhrases  [][]string          `json:"errPhrases"`
	Ladder      []string            `json:"ladder"`
	Pro         []string            `json:"pro"`
	Con         []string            `json:"con"`
	DebateQ     []string            `json:"debateQ"`
	Acks        []string            `json:"acks"`
	EndWords    []string            `json:"endWords"`
}

var D dataT
var phUp = map[string][]string{}

type errP struct {
	w    []string
	r, y string
}

var errs []errP

func init() {
	if err := json.Unmarshal([]byte(dataJSON), &D); err != nil {
		panic(err)
	}
	for _, raw := range D.PhraseUp {
		var a []json.RawMessage
		_ = json.Unmarshal(raw, &a)
		var p string
		var b []string
		_ = json.Unmarshal(a[0], &p)
		_ = json.Unmarshal(a[1], &b)
		phUp[p] = b
	}
	for _, e := range D.ErrPhrases {
		errs = append(errs, errP{strings.Split(e[0], " "), e[1], e[2]})
	}
}

func has(a []string, x string) bool {
	for _, y := range a {
		if y == x {
			return true
		}
	}
	return false
}
func isUp(s string) bool {
	r := []rune(s)
	return len(r) > 0 && unicode.IsUpper(r[0])
}
func capS(s string) string {
	r := []rune(s)
	if len(r) == 0 {
		return s
	}
	r[0] = unicode.ToUpper(r[0])
	return string(r)
}
func matchCase(orig, rep string) string {
	if isUp(orig) && !isUp(rep) {
		return capS(rep)
	}
	return rep
}
func sl(cs []rune, a, b int) string { return string(cs[a:b]) }
func lower(s string) string       { return strings.ReplaceAll(strings.ToLower(s), "’", "'") }
func isAlnum(c rune) bool         { return unicode.IsLetter(c) || unicode.IsNumber(c) }

func Tokenize(cs []rune) []Tok {
	var out []Tok
	n, i := len(cs), 0
	for i < n {
		if isAlnum(cs[i]) {
			j := i + 1
			for j < n && (isAlnum(cs[j]) || ((cs[j] == '\'' || cs[j] == '’' || cs[j] == '-') && j+1 < n && isAlnum(cs[j+1]))) {
				j++
			}
			w := sl(cs, i, j)
			out = append(out, Tok{w, lower(w), i, j})
			i = j
		} else {
			i++
		}
	}
	return out
}

func ScanUpgrades(text string, max int) []Hit {
	cs := []rune(text)
	tk := Tokenize(cs)
	n := len(tk)
	hits := []Hit{}
	skipVerbs := []string{"get", "got", "use", "used", "need", "needed", "start", "started", "help", "helped"}
	hit := func(i, l int, better []string) {
		hits = append(hits, Hit{tk[i].Start, tk[i+l-1].End, sl(cs, tk[i].Start, tk[i+l-1].End), append([]string{}, better...)})
	}
	i := 0
	for i < n {
		lw := tk[i].LW
		if has(D.Int, lw) && i+1 < n {
			if b, ok := D.AdjUp[tk[i+1].LW]; ok {
				hit(i, 2, b)
				i += 2
				continue
			}
		}
		matched := false
		for _, l := range []int{4, 3, 2} {
			if i+l <= n {
				parts := make([]string, l)
				for k := 0; k < l; k++ {
					parts[k] = tk[i+k].LW
				}
				if b, ok := phUp[strings.Join(parts, " ")]; ok {
					hit(i, l, b)
					i += l
					matched = true
					break
				}
			}
		}
		if matched {
			continue
		}
		if b, ok := D.WordUp[lw]; ok {
			skipFixed := has(skipVerbs, lw) && ((i+1 < n && has(D.FixedNext, tk[i+1].LW)) || (i > 0 && has(D.FixedPrev, tk[i-1].LW)))
			capSkip := has(D.CapWords, lw) && len(hits) > 4
			if !skipFixed && !capSkip {
				hit(i, 1, b)
			}
		}
		i++
	}
	if len(hits) > max {
		hits = hits[:max]
	}
	return hits
}

func vowelStart(w string) bool {
	for _, p := range []string{"uni", "use", "eu", "one", "once"} {
		if strings.HasPrefix(w, p) {
			return false
		}
	}
	if len(w) > 0 && strings.ContainsRune("aeiou", rune(w[0])) {
		return true
	}
	for _, p := range []string{"hour", "honest", "heir"} {
		if strings.HasPrefix(w, p) {
			return true
		}
	}
	return false
}
func fixArticles(text string) string {
	cs := []rune(text)
	tk := Tokenize(cs)
	var out strings.Builder
	pos := 0
	for k := 0; k+1 < len(tk); k++ {
		t := tk[k]
		if t.LW != "a" && t.LW != "an" {
			continue
		}
		gap := sl(cs, t.End, tk[k+1].Start)
		if gap != " " && gap != " {{" {
			continue
		}
		want := "a"
		if vowelStart(tk[k+1].LW) {
			want = "an"
		}
		if want == t.LW {
			continue
		}
		out.WriteString(sl(cs, pos, t.Start))
		out.WriteString(matchCase(t.W, want))
		pos = t.End
	}
	out.WriteString(sl(cs, pos, len(cs)))
	return out.String()
}
func ApplyUpgrades(text string, hits []Hit, mark bool) string {
	cs := []rune(text)
	var out strings.Builder
	pos := 0
	for _, h := range hits {
		out.WriteString(sl(cs, pos, h.Start))
		if mark {
			out.WriteString("{{")
		}
		out.WriteString(matchCase(h.Used, h.Better[0]))
		if mark {
			out.WriteString("}}")
		}
		pos = h.End
	}
	out.WriteString(sl(cs, pos, len(cs)))
	return fixArticles(out.String())
}

var sentEnd = regexp.MustCompile(`[.!?]`)
var firstWord = regexp.MustCompile(`[\p{L}\p{N}][\p{L}\p{N}_'’-]*`)

func pastBase(v string) (string, bool) {
	if p, ok := D.RegPast[v]; ok {
		return p, true
	}
	p, ok := D.IrregPast[v]
	return p, ok
}

func CheckGrammar(text string) (string, []Edit) {
	cs := []rune(text)
	tk := Tokenize(cs)
	n := len(tk)
	sent := make([]int, n)
	sid := 0
	for k := 0; k < n; k++ {
		if k > 0 && sentEnd.MatchString(sl(cs, tk[k-1].End, tk[k].Start)) {
			sid++
		}
		sent[k] = sid
	}
	past := map[int]bool{}
	for k := 0; k < n; k++ {
		if has(D.PastWords, tk[k].LW) || (tk[k].LW == "last" && k+1 < n && sent[k+1] == sent[k] && has(D.LastWords, tk[k+1].LW)) {
			past[sent[k]] = true
		}
	}
	used := make([]bool, n)
	edits := []Edit{}
	push := func(a, b int, right, why string) {
		edits = append(edits, Edit{Start: tk[a].Start, End: tk[b].End, Wrong: sl(cs, tk[a].Start, tk[b].End), Right: right, Why: why, a: a})
		for k := a; k <= b; k++ {
			used[k] = true
		}
	}
	atStartOrFree := func(i int) bool { return i == 0 || sent[i-1] != sent[i] || !has(D.Aux, tk[i-1].LW) }
	afterAux := func(i int) bool {
		aux := tk[i].LW
		isPast := aux == "did" || aux == "didn't"
		j := i + 1
		if isPast && j < n && has(D.Subjects, tk[j].LW) {
			j++
		}
		if j < n && tk[j].LW == "not" {
			j++
		}
		if j >= n || used[j] || sent[j] != sent[i] {
			return false
		}
		m := D.ThirdToBase
		why := "After does use the base verb"
		if isPast {
			m = D.PastToBase
			why = "After did use the base verb"
		}
		b, ok := m[tk[j].LW]
		if !ok {
			return false
		}
		push(j, j, matchCase(tk[j].W, b), why)
		return true
	}
	for i := 0; i < n; i++ {
		if used[i] {
			continue
		}
		lw := tk[i].LW
		done := false
		for _, e := range errs {
			l := len(e.w)
			if i+l > n {
				continue
			}
			anyUsed := false
			for k := i; k < i+l; k++ {
				if used[k] {
					anyUsed = true
				}
			}
			if anyUsed {
				continue
			}
			ok := true
			for k := 0; k < l; k++ {
				if tk[i+k].LW != e.w[k] {
					ok = false
					break
				}
			}
			if ok {
				push(i, i+l-1, matchCase(tk[i].W, e.r), e.y)
				done = true
				break
			}
		}
		if done {
			continue
		}
		if tk[i].W == "i" {
			push(i, i, "I", "Always capitalise \"I\"")
		}
		if i+1 < n && !used[i+1] && sent[i] == sent[i+1] && lw == tk[i+1].LW && !has([]string{"had", "that", "very", "really", "so", "bye", "no"}, lw) {
			push(i, i+1, tk[i].W, "Repeated word")
			continue
		}
		if has(D.Subjects, lw) && i+1 < n && !used[i+1] && sent[i] == sent[i+1] {
			v := tk[i+1].LW
			pv, hasPv := pastBase(v)
			hes := lw == "he" || lw == "she" || lw == "it"
			if past[sent[i]] && hasPv && pv != v && atStartOrFree(i) {
				push(i+1, i+1, matchCase(tk[i+1].W, pv), "Use the past tense with a past time word")
				continue
			}
			if hes && v == "don't" {
				push(i+1, i+1, "doesn't", "He/she/it takes doesn't")
				afterAux(i + 1)
				continue
			}
			if t3, ok := D.Third[v]; hes && !past[sent[i]] && ok && atStartOrFree(i) {
				push(i+1, i+1, matchCase(tk[i+1].W, t3), "He/she/it needs the -s form of the verb")
				continue
			}
			if tb, ok := D.ThirdToBase[v]; ok && (lw == "i" || lw == "we" || lw == "you" || lw == "they") {
				push(i+1, i+1, matchCase(tk[i+1].W, tb), "I/we/you/they use the base verb")
				continue
			}
			if v == "was" && (lw == "they" || lw == "we" || lw == "you") {
				push(i+1, i+1, "were", "Use were with "+lw)
				continue
			}
			if v == "were" && (lw == "i" || lw == "he" || lw == "she" || lw == "it") && !(i > 0 && sent[i-1] == sent[i] && has([]string{"if", "wish", "as", "though"}, tk[i-1].LW)) {
				push(i+1, i+1, "was", "Use was with "+lw)
				continue
			}
		}
		if lw == "did" || lw == "didn't" || lw == "does" || lw == "doesn't" {
			if afterAux(i) {
				continue
			}
		}
		if m, ok := D.Mass[lw]; ok {
			push(i, i, matchCase(tk[i].W, m), "This noun is uncountable (no -s)")
			continue
		}
	}
	findEdit := func(a int) *Edit {
		for k := range edits {
			if edits[k].a == a {
				return &edits[k]
			}
		}
		return nil
	}
	for i := 0; i+1 < n; i++ {
		if used[i] || (tk[i].LW != "a" && tk[i].LW != "an") {
			continue
		}
		word := tk[i+1].LW
		if e := findEdit(i + 1); e != nil {
			word = firstWord.FindString(strings.ToLower(e.Right))
		}
		want := "a"
		if vowelStart(word) {
			want = "an"
		}
		if want != tk[i].LW {
			push(i, i, matchCase(tk[i].W, want), "Use \"a\" before a consonant sound and \"an\" before a vowel sound")
		}
	}
	for k := 0; k < n; k++ {
		if k > 0 && sent[k-1] == sent[k] {
			continue
		}
		if e := findEdit(k); e != nil {
			r := []rune(e.Right)
			if len(r) > 0 && unicode.IsLower(r[0]) {
				e.Right = capS(e.Right)
			}
		} else if !used[k] && unicode.IsLower([]rune(tk[k].W)[0]) {
			push(k, k, capS(tk[k].W), "Start a sentence with a capital letter")
		}
	}
	sort.SliceStable(edits, func(x, y int) bool { return edits[x].Start < edits[y].Start })
	var out strings.Builder
	pos := 0
	for _, e := range edits {
		out.WriteString(sl(cs, pos, e.Start))
		out.WriteString(e.Right)
		pos = e.End
	}
	out.WriteString(sl(cs, pos, len(cs)))
	return out.String(), edits
}

func CheckText(text string) Check {
	corrected, edits := CheckGrammar(text)
	hits := ScanUpgrades(corrected, 6)
	up := corrected
	if len(hits) > 0 {
		up = ApplyUpgrades(corrected, hits, false)
	}
	return Check{corrected, edits, hits, up}
}

func NormWord(w string) string {
	var b strings.Builder
	for _, c := range lower(w) {
		if (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '\'' {
			b.WriteRune(c)
		}
	}
	return strings.Trim(b.String(), "'")
}
func lev(a, b []rune) int {
	m, n := len(a), len(b)
	if m == 0 {
		return n
	}
	if n == 0 {
		return m
	}
	p := make([]int, n+1)
	for j := range p {
		p[j] = j
	}
	for i := 1; i <= m; i++ {
		c := make([]int, n+1)
		c[0] = i
		for j := 1; j <= n; j++ {
			cost := 1
			if a[i-1] == b[j-1] {
				cost = 0
			}
			c[j] = min(p[j]+1, min(c[j-1]+1, p[j-1]+cost))
		}
		p = c
	}
	return p[n]
}
func normAll(s string) []string {
	var out []string
	for _, w := range strings.Fields(s) {
		if n := NormWord(w); n != "" {
			out = append(out, n)
		}
	}
	return out
}
func ReadScore(page, heard string) Score {
	a, b := normAll(page), normAll(heard)
	lim, m := min(len(a), len(b)+40), len(b)
	dp := make([][]int, lim+1)
	for i := range dp {
		dp[i] = make([]int, m+1)
	}
	for i := lim - 1; i >= 0; i-- {
		for j := m - 1; j >= 0; j-- {
			if a[i] == b[j] {
				dp[i][j] = dp[i+1][j+1] + 1
			} else {
				dp[i][j] = max(dp[i+1][j], dp[i][j+1])
			}
		}
	}
	ok := make([]bool, len(a))
	type pr struct{ i, j int }
	pairs := []pr{}
	i, j := 0, 0
	for i < lim && j < m {
		if a[i] == b[j] {
			ok[i] = true
			pairs = append(pairs, pr{i, j})
			i++
			j++
		} else if dp[i+1][j] >= dp[i][j+1] {
			i++
		} else {
			j++
		}
	}
	last := -1
	if len(pairs) > 0 {
		last = pairs[len(pairs)-1].i
	}
	wrong := []Wrong{}
	ai, aj := -1, -1
	for _, t := range append(pairs, pr{last + 1, m}) {
		ti, tj := t.i, t.j
		var ps, hs []int
		for x := ai + 1; x < ti; x++ {
			if x <= last {
				ps = append(ps, x)
			}
		}
		for y := aj + 1; y < tj; y++ {
			hs = append(hs, y)
		}
		usedH := map[int]bool{}
		for _, x := range ps {
			ax := []rune(a[x])
			best, bd := -1, 9
			lm := max(1, len(ax)/2)
			for _, y := range hs {
				if usedH[y] {
					continue
				}
				d := lev(ax, []rune(b[y]))
				if d < bd && d <= lm {
					bd, best = d, y
				}
			}
			if best < 0 && len(hs) >= len(ps) {
				for _, y := range hs {
					if !usedH[y] {
						best = y
						break
					}
				}
			}
			if best >= 0 {
				usedH[best] = true
				wrong = append(wrong, Wrong{x, a[x], b[best], "say"})
			} else {
				wrong = append(wrong, Wrong{x, a[x], "", "skip"})
			}
		}
		ai, aj = ti, tj
	}
	read := last + 1
	good := 0
	for k := 0; k < read; k++ {
		if ok[k] {
			good++
		}
	}
	pct := 0
	if read > 0 {
		pct = int(math.Floor(float64(good)/float64(read)*100 + 0.5))
	}
	return Score{read, good, pct, len(a), wrong}
}

func lowT(t string) string {
	t = strings.TrimRight(t, ".?!")
	t = strings.TrimSpace(t)
	c := []rune(t)
	startsI := strings.HasPrefix(t, "I") && (len(c) < 2 || !(isAlnum(c[1]) || c[1] == '_'))
	if len(c) > 1 && unicode.IsUpper(c[0]) && !unicode.IsUpper(c[1]) && !startsI {
		c[0] = unicode.ToLower(c[0])
	}
	return string(c)
}
func stripP(t string) string {
	var b strings.Builder
	for _, c := range lower(t) {
		if (c >= 'a' && c <= 'z') || c == '\'' || c == ' ' {
			b.WriteRune(c)
		} else {
			b.WriteRune(' ')
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}
func IsEnd(text string) bool { return has(D.EndWords, stripP(text)) }
func CoachReply(topic, mode string, turn int, text, stance string) string {
	if topic == "" {
		topic = "this topic"
	}
	t := lowT(topic)
	if IsEnd(text) {
		if mode == "debate" {
			return "Well argued! We debated \"" + strings.TrimRight(topic, ".?!") + "\" from both sides. Your coach notes are ready."
		}
		return "Great talk about " + t + ". Your coach notes are ready."
	}
	if mode == "debate" {
		side := D.Pro
		if stance == "pro" {
			side = D.Con
		}
		return D.Acks[turn%len(D.Acks)] + " " + side[turn%len(side)] + " " + D.DebateQ[turn%len(D.DebateQ)]
	}
	return D.Acks[turn%len(D.Acks)] + " " + strings.ReplaceAll(D.Ladder[turn%len(D.Ladder)], "{T}", t)
}
