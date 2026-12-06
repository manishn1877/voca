// Command voca: CLI + tiny web server (serves ../web and a JSON API).
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strconv"

	"github.com/voca/vocacore/vocacore"
)

func js(v any) string {
	var b bytes.Buffer
	e := json.NewEncoder(&b)
	e.SetEscapeHTML(false)
	_ = e.Encode(v)
	return b.String()
}
func arg(a []string, i int, d string) string {
	if i < len(a) {
		return a[i]
	}
	return d
}
func main() {
	a := os.Args[1:]
	if len(a) == 0 {
		fmt.Fprintln(os.Stderr, "usage: voca check TEXT | read PAGE HEARD | coach TOPIC MODE TURN TEXT [pro|con] | serve [addr] [webdir]")
		os.Exit(2)
	}
	switch a[0] {
	case "check":
		fmt.Print(js(vocacore.CheckText(arg(a, 1, ""))))
	case "read":
		fmt.Print(js(vocacore.ReadScore(arg(a, 1, ""), arg(a, 2, ""))))
	case "coach":
		turn, _ := strconv.Atoi(arg(a, 3, "0"))
		fmt.Print(js(vocacore.CoachReply(arg(a, 1, ""), arg(a, 2, "talk"), turn, arg(a, 4, ""), arg(a, 5, "pro"))))
	case "serve":
		addr, dir := arg(a, 1, ":8080"), arg(a, 2, "../web")
		http.Handle("/", http.FileServer(http.Dir(dir)))
		http.HandleFunc("/api/check", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			fmt.Fprint(w, js(vocacore.CheckText(r.URL.Query().Get("text"))))
		})
		http.HandleFunc("/api/read", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			fmt.Fprint(w, js(vocacore.ReadScore(r.URL.Query().Get("page"), r.URL.Query().Get("heard"))))
		})
		fmt.Println("Voca on http://localhost" + addr)
		_ = http.ListenAndServe(addr, nil)
	}
}
