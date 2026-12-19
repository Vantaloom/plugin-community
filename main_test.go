package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"vantaloom.dev/sdk/go/plugin"
)

func TestCommunityRoutesForwardIssueInteractions(t *testing.T) {
	type forwarded struct {
		Method string          `json:"method"`
		Path   string          `json:"path"`
		Body   json.RawMessage `json:"body"`
	}
	seen := make(chan forwarded, 4)
	kernel := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/internal/account/hub-forward" {
			http.NotFound(w, r)
			return
		}
		var fw forwarded
		if err := json.NewDecoder(r.Body).Decode(&fw); err != nil {
			t.Errorf("decode forward envelope: %v", err)
		}
		seen <- fw
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer kernel.Close()

	mux := http.NewServeMux()
	registerCommunityRoutes(plugin.RuntimeEnv{
		PluginID: "official.community", KernelURL: kernel.URL, InternalToken: "tok", BaseClient: kernel.Client(),
	}, mux)

	call := func(method, path, body string) forwarded {
		t.Helper()
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s %s got %d: %s", method, path, rec.Code, rec.Body.String())
		}
		return <-seen
	}

	fw := call(http.MethodGet, "/official.community/api/issues/iss_1/comments", "")
	if fw.Method != http.MethodGet || fw.Path != "/api/issues/iss_1/comments" {
		t.Fatalf("comments list forwarded incorrectly: %+v", fw)
	}
	fw = call(http.MethodPost, "/official.community/api/issues/iss_1/comments", `{"content":"补充复现步骤"}`)
	if fw.Method != http.MethodPost || fw.Path != "/api/issues/iss_1/comments" || !strings.Contains(string(fw.Body), "补充复现步骤") {
		t.Fatalf("comment create forwarded incorrectly: %+v", fw)
	}
	fw = call(http.MethodPost, "/official.community/api/issues/iss_1/images", `{"filename":"screen.png","dataBase64":"aGVsbG8="}`)
	if fw.Method != http.MethodPost || fw.Path != "/api/issues/iss_1/images" || !strings.Contains(string(fw.Body), "dataBase64") {
		t.Fatalf("screenshot forwarded incorrectly: %+v", fw)
	}
	fw = call(http.MethodGet, "/official.community/api/issues/iss_1/images/img_1", "")
	if fw.Method != http.MethodGet || fw.Path != "/api/issues/iss_1/images/img_1" {
		t.Fatalf("image download forwarded incorrectly: %+v", fw)
	}
}
