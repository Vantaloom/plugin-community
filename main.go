// Binary `plugin-community` (`official.community`) provides in-app issue & feature feedback
// backed by Vantaloom Hub's retained `/api/issues` endpoints via `builtin.account`'s secure proxy.
package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"vantaloom.dev/sdk/go/plugin"
)

func registerCommunityRoutes(env plugin.RuntimeEnv, mux *http.ServeMux) {
	acctClient := env.CapabilityClient("account")
	kernelBase := strings.TrimRight(env.KernelURL, "/")

	forwardIssues := func(w http.ResponseWriter, r *http.Request, method, hubPath string, body json.RawMessage) {
		payload, _ := json.Marshal(map[string]any{
			"method": method,
			"path":   hubPath,
			"body":   body,
		})
		req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, kernelBase+"/internal/account/hub-forward", bytes.NewReader(payload))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := acctClient.Do(req)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadGateway)
			return
		}
		defer resp.Body.Close()
		if ct := resp.Header.Get("Content-Type"); ct != "" {
			w.Header().Set("Content-Type", ct)
		}
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
	}

	mux.HandleFunc("GET /official.community/api/issues", func(w http.ResponseWriter, r *http.Request) {
		forwardIssues(w, r, http.MethodGet, "/api/issues", nil)
	})

	mux.HandleFunc("POST /official.community/api/issues", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(io.LimitReader(r.Body, 4<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		forwardIssues(w, r, http.MethodPost, "/api/issues", raw)
	})

	mux.HandleFunc("GET /official.community/api/issues/{issueID}/comments", func(w http.ResponseWriter, r *http.Request) {
		forwardIssues(w, r, http.MethodGet, "/api/issues/"+r.PathValue("issueID")+"/comments", nil)
	})

	mux.HandleFunc("POST /official.community/api/issues/{issueID}/comments", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		forwardIssues(w, r, http.MethodPost, "/api/issues/"+r.PathValue("issueID")+"/comments", raw)
	})

	mux.HandleFunc("POST /official.community/api/issues/{issueID}/images", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(io.LimitReader(r.Body, 12<<20))
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		forwardIssues(w, r, http.MethodPost, "/api/issues/"+r.PathValue("issueID")+"/images", raw)
	})

	mux.HandleFunc("GET /official.community/api/issues/{issueID}/images/{imageID}", func(w http.ResponseWriter, r *http.Request) {
		forwardIssues(w, r, http.MethodGet, "/api/issues/"+r.PathValue("issueID")+"/images/"+r.PathValue("imageID"), nil)
	})

}

func main() {
	plugin.Run("official.community", func(env plugin.RuntimeEnv, _ *plugin.Scope, mux *http.ServeMux) error {
		registerCommunityRoutes(env, mux)
		return nil
	})
}
