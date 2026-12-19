import * as React from "react"
import { Button, Input, SettingsCard, SettingsRow, SettingsRowLabel, Textarea, toast } from "@vantaloom/ui"
import { SETTINGS_DIALOG_IDS, settingsPagesList } from "@vantaloom/plugin-sdk"

function CommunityFeedbackPage({ ctx }) {
  const [issues, setIssues] = React.useState([])
  const [signedOut, setSignedOut] = React.useState(false)
  const [loading, setLoading] = React.useState(true)
  const [title, setTitle] = React.useState("")
  const [category, setCategory] = React.useState("bug")
  const [content, setContent] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)

  const endpoint = React.useMemo(
    () => (ctx.backend?.getConnectionSnapshot?.()?.endpoint || window.location.origin).replace(/\/+$/, ""),
    [ctx]
  )

  const loadIssues = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`${endpoint}/official.community/api/issues`, { credentials: "include" })
      if (res.status === 401) {
        setSignedOut(true)
        setIssues([])
        return
      }
      setSignedOut(false)
      const data = await res.json()
      setIssues(Array.isArray(data?.issues) ? data.issues : Array.isArray(data) ? data : [])
    } catch {
      setIssues([])
    } finally {
      setLoading(false)
    }
  }, [endpoint])

  React.useEffect(() => {
    void loadIssues()
  }, [loadIssues])

  const submit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) return
    setSubmitting(true)
    try {
      const res = await fetch(`${endpoint}/official.community/api/issues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          category,
          description: content.trim(),
          clientVersion: "1.0.0",
        }),
      })
      if (!res.ok) {
        toast.error(`提交反馈失败 (HTTP ${res.status})`)
        return
      }
      setTitle("")
      setContent("")
      toast.success("反馈已提交至 Vantaloom Hub")
      void loadIssues()
    } catch (err) {
      toast.error(String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return React.createElement(
    "div",
    { className: "flex flex-col gap-5" },
    React.createElement(
      SettingsCard,
      { title: "提交新反馈" },
      signedOut
        ? React.createElement(
            SettingsRow,
            null,
            React.createElement(
              "span",
              { className: "text-label text-muted-foreground" },
              "请先在左下角登录 Vantaloom Hub 账号后再提交或查看反馈工单。"
            )
          )
        : React.createElement(
            "form",
            { onSubmit: (e) => void submit(e), className: "flex flex-col gap-3 p-4" },
            React.createElement(
              "div",
              { className: "flex items-center gap-2" },
              React.createElement(
                "select",
                {
                  value: category,
                  onChange: (e) => setCategory(e.target.value),
                  className: "h-8 rounded-md border border-border bg-background px-2.5 text-label text-foreground",
                },
                React.createElement("option", { value: "bug" }, "缺陷报告"),
                React.createElement("option", { value: "feature" }, "功能建议"),
                React.createElement("option", { value: "question" }, "使用咨询")
              ),
              React.createElement(Input, {
                value: title,
                onChange: (e) => setTitle(e.target.value),
                placeholder: "简明概括遇到的问题或建议",
                className: "h-8 flex-1",
              })
            ),
            React.createElement(Textarea, {
              value: content,
              onChange: (e) => setContent(e.target.value),
              placeholder: "补充复现步骤、平台环境或期望行为…",
              rows: 4,
            }),
            React.createElement(
              "div",
              { className: "flex justify-end" },
              React.createElement(
                Button,
                { type: "submit", size: "sm", disabled: submitting || !title.trim() || !content.trim() },
                submitting ? "提交中…" : "提交反馈"
              )
            )
          )
    ),
    React.createElement(
      SettingsCard,
      {
        title: "我的历史反馈",
        action: React.createElement(
          Button,
          { type: "button", size: "sm", variant: "outline", disabled: loading, onClick: () => void loadIssues() },
          "刷新"
        ),
      },
      issues.length === 0
        ? React.createElement(
            SettingsRow,
            null,
            React.createElement("span", { className: "text-label text-muted-foreground" }, loading ? "读取中…" : "暂无反馈记录")
          )
        : issues.map((it) =>
            React.createElement(
              SettingsRow,
              { key: it.id || it.title, className: "min-h-11 py-2" },
              React.createElement(SettingsRowLabel, null, it.title),
              React.createElement(
                "span",
                { className: "shrink-0 rounded-full bg-foreground/[0.06] px-2 py-0.5 text-caption text-muted-foreground" },
                it.status || "open"
              )
            )
          )
    )
  )
}

export default {
  id: "market:official.community",
  apply(ctx) {
    ctx.ui.contribute(settingsPagesList(SETTINGS_DIALOG_IDS.extensions), {
      id: "market-plugin:official.community",
      group: "extensions",
      order: 88,
      label: "社区与反馈",
      description: "向 Vantaloom Hub 提交反馈并查看处理进度",
      mode: "scroll",
      render: () => React.createElement(CommunityFeedbackPage, { ctx }),
    })
  },
}
