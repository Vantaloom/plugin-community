import * as React from "react"
import { Button, Input, SettingsCard, SettingsRow, SettingsRowLabel, Textarea, toast } from "@vantaloom/ui"
import { SETTINGS_DIALOG_IDS, settingsPagesList } from "@vantaloom/plugin-sdk"

const h = React.createElement

const STATUS_META = {
  pending: { label: "待处理", progress: 20, badgeClass: "bg-warning/15 text-warning-ink", barClass: "bg-warning" },
  preparing: { label: "处理中", progress: 62, badgeClass: "bg-info/15 text-info-ink", barClass: "bg-info" },
  done: { label: "已完成", progress: 100, badgeClass: "bg-success/15 text-success-ink", barClass: "bg-success" },
  noplan: { label: "暂不计划", progress: 100, badgeClass: "bg-muted text-muted-foreground", barClass: "bg-muted-foreground/50" },
}

function statusMeta(status) {
  return STATUS_META[status] || STATUS_META.pending
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const rd = new FileReader()
    rd.onerror = () => reject(rd.error || new Error("读取截图失败"))
    rd.onload = () => {
      const text = String(rd.result || "")
      const comma = text.indexOf(",")
      resolve(comma >= 0 ? text.slice(comma + 1) : text)
    }
    rd.readAsDataURL(file)
  })
}

function ProgressBar({ value, barClass }) {
  return h(
    "div",
    { className: "h-1.5 w-28 overflow-hidden rounded-full bg-foreground/[0.08]" },
    h("div", {
      className: `h-full rounded-full transition-all duration-150 ${barClass}`,
      style: { width: `${value}%` },
    })
  )
}

function StatusBadge({ status }) {
  const meta = statusMeta(status)
  return h(
    "span",
    { className: "inline-flex items-center gap-2" },
    h(
      "span",
      {
        className: `shrink-0 rounded-full px-2 py-0.5 text-caption font-medium ${meta.badgeClass}`,
      },
      meta.label
    ),
    h(ProgressBar, { value: meta.progress, barClass: meta.barClass })
  )
}

function CommunityFeedbackPage({ ctx }) {
  const [issues, setIssues] = React.useState([])
  const [signedOut, setSignedOut] = React.useState(false)
  const [loading, setLoading] = React.useState(true)
  const [title, setTitle] = React.useState("")
  const [category, setCategory] = React.useState("bug")
  const [content, setContent] = React.useState("")
  const [shot, setShot] = React.useState(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [openIssueId, setOpenIssueId] = React.useState("")
  const [comments, setComments] = React.useState([])
  const [commentsLoading, setCommentsLoading] = React.useState(false)
  const [reply, setReply] = React.useState("")
  const [replying, setReplying] = React.useState(false)
  const fileInputRef = React.useRef(null)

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
      if (!res.ok) {
        toast.error(`读取反馈失败 (HTTP ${res.status})`)
        return
      }
      setSignedOut(false)
      const data = await res.json()
      setIssues(Array.isArray(data?.issues) ? data.issues : Array.isArray(data) ? data : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [endpoint])

  const loadComments = React.useCallback(
    async (issueID) => {
      setCommentsLoading(true)
      try {
        const res = await fetch(`${endpoint}/official.community/api/issues/${encodeURIComponent(issueID)}/comments`, {
          credentials: "include",
        })
        if (!res.ok) {
          toast.error(`读取回复失败 (HTTP ${res.status})`)
          return
        }
        const data = await res.json()
        setComments(Array.isArray(data?.comments) ? data.comments : [])
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err))
      } finally {
        setCommentsLoading(false)
      }
    },
    [endpoint]
  )

  React.useEffect(() => {
    void loadIssues()
  }, [loadIssues])

  const openIssue = (it) => {
    const id = String(it.id || "")
    if (!id) return
    if (openIssueId === id) {
      setOpenIssueId("")
      setComments([])
      return
    }
    setOpenIssueId(id)
    setReply("")
    void loadComments(id)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (submitting || !title.trim() || !content.trim()) return
    if (shot && shot.size > 8 * 1024 * 1024) {
      toast.error("截图过大（上限 8MB）")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch(`${endpoint}/official.community/api/issues`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: title.trim(), type: category, content: content.trim() }),
      })
      if (!res.ok) {
        toast.error(`提交反馈失败 (HTTP ${res.status})`)
        return
      }
      setTitle("")
      setContent("")
      setShot(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
      void loadIssues()
      if (!shot) {
        toast.success("反馈已提交至 Vantaloom Hub")
        return
      }
      try {
        const created = await res.json()
        const issueID = String(created?.issue?.id || "")
        if (!issueID) throw new Error("缺少反馈编号")
        const dataBase64 = await fileToBase64(shot)
        const imgRes = await fetch(`${endpoint}/official.community/api/issues/${encodeURIComponent(issueID)}/images`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ filename: shot.name || "screenshot.png", mime: shot.type || "image/png", dataBase64 }),
        })
        if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status}`)
        toast.success("反馈和截图已提交至 Vantaloom Hub")
        void loadIssues()
      } catch (err) {
        toast.error(`反馈已创建，截图上传失败（${err instanceof Error ? err.message : String(err)}）`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  const sendReply = async (issueID) => {
    if (!reply.trim() || replying) return
    setReplying(true)
    try {
      const res = await fetch(`${endpoint}/official.community/api/issues/${encodeURIComponent(issueID)}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: reply.trim() }),
      })
      if (!res.ok) {
        toast.error(`发送回复失败 (HTTP ${res.status})`)
        return
      }
      setReply("")
      await loadComments(issueID)
      void loadIssues()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setReplying(false)
    }
  }

  const openIssueData = issues.find((it) => String(it.id || "") === openIssueId)

  return h(
    "div",
    { className: "flex flex-col gap-5" },
    h(
      SettingsCard,
      { title: "提交新反馈" },
      signedOut
        ? h(
            SettingsRow,
            null,
            h("span", { className: "text-label text-muted-foreground" }, "未登录 Vantaloom Hub")
          )
        : h(
            "form",
            { onSubmit: (e) => void submit(e), className: "flex flex-col gap-3 p-4" },
            h(
              "div",
              { className: "flex items-center gap-2" },
              h(
                "select",
                {
                  value: category,
                  onChange: (e) => setCategory(e.target.value),
                  className: "h-8 rounded-md border border-border bg-background px-2.5 text-label text-foreground",
                },
                h("option", { value: "bug" }, "缺陷报告"),
                h("option", { value: "feature" }, "功能建议"),
                h("option", { value: "other" }, "使用咨询")
              ),
              h(Input, {
                value: title,
                onChange: (e) => setTitle(e.target.value),
                placeholder: "简明概括遇到的问题或建议",
                className: "h-8 flex-1",
              }),
              h(Button, { type: "submit", size: "sm", disabled: submitting || !title.trim() || !content.trim() }, submitting ? "提交中…" : "提交反馈")
            ),
            h(Textarea, {
              value: content,
              onChange: (e) => setContent(e.target.value),
              placeholder: "补充复现步骤、平台环境或期望行为…",
              rows: 4,
            }),
            h(
              "div",
              { className: "flex items-center gap-2" },
              h("input", {
                ref: fileInputRef,
                type: "file",
                accept: "image/png,image/jpeg,image/webp,image/gif",
                className: "hidden",
                onChange: (e) => setShot(e.target.files?.[0] || null),
              }),
              h(
                Button,
                { type: "button", size: "sm", variant: "outline", onClick: () => fileInputRef.current?.click() },
                shot ? "更换截图" : "附加截图"
              ),
              h(
                "span",
                { className: "min-w-0 flex-1 truncate text-label text-muted-foreground" },
                shot ? `${shot.name} · ${(shot.size / 1024).toFixed(0)} KB` : "未选择截图"
              ),
              shot
                ? h(
                    Button,
                    {
                      type: "button",
                      size: "sm",
                      variant: "ghost",
                      onClick: () => {
                        setShot(null)
                        if (fileInputRef.current) fileInputRef.current.value = ""
                      },
                    },
                    "移除"
                  )
                : null
            )
          )
    ),
    h(
      SettingsCard,
      {
        title: "我的历史反馈",
        action: h(Button, { type: "button", size: "sm", variant: "outline", disabled: loading, onClick: () => void loadIssues() }, "刷新"),
      },
      issues.length === 0
        ? h(SettingsRow, null, h("span", { className: "text-label text-muted-foreground" }, loading ? "读取中…" : "暂无反馈记录"))
        : issues.map((it) => {
            const id = String(it.id || it.title)
            const active = id === openIssueId
            return h(
              "button",
              {
                key: id,
                type: "button",
                onClick: () => openIssue(it),
                className: `flex min-h-12 w-full items-center justify-between gap-3 border-b border-border px-4 py-2.5 text-left transition-colors last:border-b-0 hover:bg-muted/40 ${active ? "bg-muted/50" : ""}`,
              },
              h(
                "div",
                { className: "min-w-0 flex-1" },
                h("div", { className: "truncate text-body font-medium text-foreground" }, it.title),
                h(
                  "div",
                  { className: "mt-0.5 truncate text-caption text-muted-foreground" },
                  `${it.type === "bug" ? "缺陷" : it.type === "feature" ? "建议" : "咨询"} · ${it.createdAt ? new Date(it.createdAt).toLocaleString() : ""}`
                )
              ),
              h(StatusBadge, { status: it.status })
            )
          })
    ),
    openIssueData
      ? h(
          SettingsCard,
          { title: "工单详情与回复" },
          h(
            "div",
            { className: "flex flex-col gap-4 p-4" },
            h(
              "div",
              null,
              h("div", { className: "text-body font-semibold text-foreground" }, openIssueData.title),
              h("div", { className: "mt-2 whitespace-pre-wrap text-label leading-relaxed text-muted-foreground" }, openIssueData.content || "无补充描述")
            ),
            Array.isArray(openIssueData.images) && openIssueData.images.length > 0
              ? h(
                  "div",
                  { className: "flex flex-wrap gap-2" },
                  openIssueData.images.map((img) =>
                    h("img", {
                      key: img.id,
                      src: `${endpoint}/official.community/api/issues/${encodeURIComponent(openIssueId)}/images/${encodeURIComponent(img.id)}`,
                      alt: img.filename || "反馈截图",
                      className: "max-h-44 rounded-lg border border-border object-contain",
                    })
                  )
                )
              : null,
            h(
              "div",
              { className: "flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3" },
              h("div", { className: "text-label font-medium text-foreground" }, "处理回复"),
              commentsLoading
                ? h("div", { className: "text-label text-muted-foreground" }, "读取回复中…")
                : comments.length === 0
                  ? h("div", { className: "text-label text-muted-foreground" }, "暂无回复")
                  : comments.map((c) =>
                      h(
                        "div",
                        { key: c.id, className: "rounded-md bg-background px-3 py-2" },
                        h(
                          "div",
                          { className: "mb-1 flex items-center gap-2 text-caption text-muted-foreground" },
                          h("span", { className: c.admin ? "font-semibold text-info-ink" : "font-medium text-foreground" }, c.admin ? `官方 · ${c.authorName || "Hub 管理员"}` : c.authorName || "我"),
                          h("span", null, c.createdAt ? new Date(c.createdAt).toLocaleString() : "")
                        ),
                        h("div", { className: "whitespace-pre-wrap text-label text-foreground" }, c.content)
                      )
                    ),
              h(Textarea, { value: reply, onChange: (e) => setReply(e.target.value), rows: 3, placeholder: "补充复现信息或回复官方处理进展…" }),
              h(
                "div",
                { className: "flex justify-end" },
                h(Button, { type: "button", size: "sm", disabled: replying || !reply.trim(), onClick: () => void sendReply(openIssueId) }, replying ? "发送中…" : "发送回复")
              )
            )
          )
        )
      : null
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
      description: "向 Vantaloom Hub 提交截图反馈并跟踪处理回复",
      mode: "scroll",
      render: () => h(CommunityFeedbackPage, { ctx }),
    })
  },
}
