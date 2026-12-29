import { baseApi } from "./baseApi"
import { normalizeCrmSummary } from "./leadsApi"
import type {
  BulkAction,
  BuyerEnquiry,
  ChatMessage,
  ChatThread,
  CrmAccount,
  CrmAnalytics,
  CrmField,
  CrmFieldType,
  CrmLeadFull,
  CrmLeadPatch,
  CrmLeadQuery,
  CrmRule,
  CrmRuleRun,
  CrmSettings,
  CrmSort,
  CrmStageFull,
  CrmSummaryFull,
  CrmTag,
  CrmTask,
  CrmTaskWithLead,
  CrmView,
  MyProject,
  ReplyTemplate,
  StageType,
  TagColor,
  TeamInvite,
  TeamMember,
  TeamRole,
} from "@/lib/crm/types"

/**
 * CRM Phase 2/3 endpoints — CRM-API-SPEC-FOR-AMAAN.md (Parts A–D). Real
 * URLs and shapes; in demo mode the base query answers them from the
 * in-browser stand-in. Screens check useCrmFeature() before calling an
 * endpoint that isn't live yet.
 */
const clean = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<T>

type Data<T> = { data: T }
const unwrap = <T,>(res: Data<T>) => res.data

export const crmApi = baseApi.injectEndpoints({
  endpoints: (b) => ({
    // A4 + C5 — the full lead list (search, filters, sort)
    getCrmLeadsFull: b.query<{ leads: CrmLeadFull[]; nextCursor: string | null }, CrmLeadQuery>({
      query: (params) => ({ url: "/api/v1/crm/leads", params: clean(params) }),
      transformResponse: unwrap,
      providesTags: ["CrmLeads"],
    }),
    getCrmSummaryFull: b.query<CrmSummaryFull, void>({
      query: () => ({ url: "/api/v1/crm/summary" }),
      transformResponse: (res: Data<CrmSummaryFull>) => normalizeCrmSummary(res.data),
      providesTags: ["CrmLeads", "CrmTasks"],
    }),
    // C1
    patchCrmLead: b.mutation<CrmLeadFull, { id: string; body: CrmLeadPatch }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/leads/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { id }) => ["CrmLeads", { type: "Lead", id }, "CrmTags", "CrmTeam"],
    }),
    // C3
    getLeadTasks: b.query<CrmTask[], string>({
      query: (id) => ({ url: `/api/v1/crm/leads/${id}/tasks` }),
      transformResponse: (res: Data<{ tasks: CrmTask[] }>) => res.data.tasks,
      providesTags: ["CrmTasks"],
    }),
    addLeadTask: b.mutation<CrmTask, { leadId: string; title: string; dueAt?: string | null }>({
      query: ({ leadId, ...body }) => ({ url: `/api/v1/crm/leads/${leadId}/tasks`, method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { leadId }) => ["CrmTasks", "CrmLeads", { type: "Lead", id: leadId }],
    }),
    updateTask: b.mutation<CrmTask, { id: string; body: Partial<{ title: string; dueAt: string | null; done: boolean }> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/tasks/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTasks", "CrmLeads", "Lead"],
    }),
    deleteTask: b.mutation<{ deleted: boolean }, string>({
      query: (id) => ({ url: `/api/v1/crm/tasks/${id}`, method: "DELETE" }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTasks", "CrmLeads"],
    }),
    getTasks: b.query<{ tasks: CrmTaskWithLead[]; nextCursor: string | null }, { status?: "open" | "done"; due?: string; limit?: number }>({
      query: (params) => ({ url: "/api/v1/crm/tasks", params: clean(params) }),
      transformResponse: unwrap,
      providesTags: ["CrmTasks"],
    }),
    // C4
    getTags: b.query<CrmTag[], void>({
      query: () => ({ url: "/api/v1/crm/tags" }),
      transformResponse: (res: Data<{ tags: CrmTag[] }>) => res.data.tags,
      providesTags: ["CrmTags"],
    }),
    createTag: b.mutation<CrmTag, { name: string; color: TagColor }>({
      query: (body) => ({ url: "/api/v1/crm/tags", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTags"],
    }),
    updateTag: b.mutation<CrmTag, { id: string; body: Partial<{ name: string; color: TagColor }> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/tags/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTags"],
    }),
    deleteTag: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/tags/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmTags", "CrmLeads"],
    }),
    // C7
    getStagesFull: b.query<CrmStageFull[], void>({
      query: () => ({ url: "/api/v1/crm/stages" }),
      transformResponse: (res: Data<CrmStageFull[] | { stages: CrmStageFull[] }>) => (Array.isArray(res.data) ? res.data : res.data.stages),
      providesTags: ["CrmStages"],
    }),
    createStage: b.mutation<CrmStageFull, { name: string; color: TagColor; type: StageType }>({
      query: (body) => ({ url: "/api/v1/crm/stages", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmStages", "CrmLeads"],
    }),
    updateStage: b.mutation<CrmStageFull, { id: string; body: Partial<{ name: string; color: TagColor; type: StageType }> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/stages/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmStages", "CrmLeads"],
    }),
    reorderStages: b.mutation<CrmStageFull[], string[]>({
      query: (stageIds) => ({ url: "/api/v1/crm/stages/order", method: "PUT", body: { stageIds } }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmStages", "CrmLeads"],
    }),
    deleteStage: b.mutation<{ deleted: boolean; moved: number }, { id: string; moveTo?: string }>({
      query: ({ id, moveTo }) => ({ url: `/api/v1/crm/stages/${id}`, method: "DELETE", params: clean({ moveTo }) }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmStages", "CrmLeads"],
    }),
    // D1
    getFields: b.query<CrmField[], void>({
      query: () => ({ url: "/api/v1/crm/fields" }),
      transformResponse: (res: Data<{ fields: CrmField[] }>) => res.data.fields,
      providesTags: ["CrmFields"],
    }),
    createField: b.mutation<CrmField, { label: string; type: CrmFieldType; options?: string[]; required?: boolean }>({
      query: (body) => ({ url: "/api/v1/crm/fields", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmFields"],
    }),
    updateField: b.mutation<CrmField, { id: string; body: Partial<{ label: string; options: string[]; required: boolean }> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/fields/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmFields"],
    }),
    reorderFields: b.mutation<unknown, string[]>({
      query: (fieldIds) => ({ url: "/api/v1/crm/fields/order", method: "PUT", body: { fieldIds } }),
      invalidatesTags: ["CrmFields"],
    }),
    deleteField: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/fields/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmFields"],
    }),
    // D2
    getViews: b.query<CrmView[], void>({
      query: () => ({ url: "/api/v1/crm/views" }),
      transformResponse: (res: Data<{ views: CrmView[] }>) => res.data.views,
      providesTags: ["CrmViews"],
    }),
    createView: b.mutation<CrmView, { name: string; filters: CrmLeadQuery; sort: CrmSort; shared?: boolean }>({
      query: (body) => ({ url: "/api/v1/crm/views", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmViews"],
    }),
    deleteView: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/views/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmViews"],
    }),
    // D3
    getReplyTemplates: b.query<ReplyTemplate[], void>({
      query: () => ({ url: "/api/v1/crm/reply-templates" }),
      transformResponse: (res: Data<{ templates: ReplyTemplate[] }>) => res.data.templates,
      providesTags: ["CrmTemplates"],
    }),
    createReplyTemplate: b.mutation<ReplyTemplate, Omit<ReplyTemplate, "_id">>({
      query: (body) => ({ url: "/api/v1/crm/reply-templates", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTemplates"],
    }),
    updateReplyTemplate: b.mutation<ReplyTemplate, { id: string; body: Partial<Omit<ReplyTemplate, "_id">> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/reply-templates/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTemplates"],
    }),
    deleteReplyTemplate: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/reply-templates/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmTemplates"],
    }),
    whatsappLink: b.mutation<{ url: string }, { id: string; templateId?: string; text?: string }>({
      query: ({ id, ...body }) => ({ url: `/api/v1/crm/leads/${id}/whatsapp-link`, method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { id }) => [{ type: "Lead", id }, "CrmLeads"],
    }),
    // D4
    getRules: b.query<CrmRule[], void>({
      query: () => ({ url: "/api/v1/crm/rules" }),
      transformResponse: (res: Data<{ rules: CrmRule[] }>) => res.data.rules,
      providesTags: ["CrmRules"],
    }),
    createRule: b.mutation<CrmRule, Omit<CrmRule, "_id" | "runCount" | "lastRunAt">>({
      query: (body) => ({ url: "/api/v1/crm/rules", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmRules"],
    }),
    updateRule: b.mutation<CrmRule, { id: string; body: Partial<Omit<CrmRule, "_id">> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/rules/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmRules"],
    }),
    deleteRule: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/rules/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmRules"],
    }),
    getRuleRuns: b.query<CrmRuleRun[], string>({
      query: (id) => ({ url: `/api/v1/crm/rules/${id}/runs` }),
      transformResponse: (res: Data<{ runs: CrmRuleRun[] }>) => res.data.runs,
      providesTags: ["CrmRules"],
    }),
    // D5
    getTeam: b.query<{ members: TeamMember[]; invites: TeamInvite[] }, void>({
      query: () => ({ url: "/api/v1/crm/team" }),
      transformResponse: unwrap,
      providesTags: ["CrmTeam"],
    }),
    inviteMember: b.mutation<TeamInvite, { name: string; mobile?: string; email?: string; role: Exclude<TeamRole, "owner"> }>({
      query: (body) => ({ url: "/api/v1/crm/team/invites", method: "POST", body: clean(body) }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTeam"],
    }),
    revokeInvite: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/team/invites/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmTeam"],
    }),
    updateMember: b.mutation<TeamMember, { id: string; body: Partial<{ role: Exclude<TeamRole, "owner">; status: "active" | "disabled" }> }>({
      query: ({ id, body }) => ({ url: `/api/v1/crm/team/members/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmTeam"],
    }),
    removeMember: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/crm/team/members/${id}`, method: "DELETE" }),
      invalidatesTags: ["CrmTeam", "CrmLeads"],
    }),
    getCrmSettings: b.query<CrmSettings, void>({
      query: () => ({ url: "/api/v1/crm/settings" }),
      transformResponse: unwrap,
      providesTags: ["CrmSettings"],
    }),
    updateCrmSettings: b.mutation<CrmSettings, Partial<CrmSettings>>({
      query: (body) => ({ url: "/api/v1/crm/settings", method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmSettings"],
    }),
    // D6
    addCoBroker: b.mutation<CrmLeadFull, { id: string; mobile: string }>({
      query: ({ id, mobile }) => ({ url: `/api/v1/crm/leads/${id}/co-broker`, method: "POST", body: { mobile } }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { id }) => ["CrmLeads", { type: "Lead", id }],
    }),
    removeCoBroker: b.mutation<CrmLeadFull, string>({
      query: (id) => ({ url: `/api/v1/crm/leads/${id}/co-broker`, method: "DELETE" }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, id) => ["CrmLeads", { type: "Lead", id }],
    }),
    // D7
    bulkLeads: b.mutation<{ updated: number; skipped: { id: string; reason: string }[] }, { leadIds: string[]; action: BulkAction; value: unknown }>({
      query: (body) => ({ url: "/api/v1/crm/leads/bulk", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["CrmLeads", "Lead"],
    }),
    // D8 — CSV text
    exportLeads: b.mutation<string, CrmLeadQuery>({
      query: (params) => ({ url: "/api/v1/crm/leads/export", params: { format: "csv", ...clean(params) }, responseHandler: "text" }),
    }),
    // D9
    getCrmAnalytics: b.query<CrmAnalytics, { from?: string; to?: string }>({
      query: (params) => ({ url: "/api/v1/crm/analytics", params: clean(params) }),
      transformResponse: unwrap,
      providesTags: ["CrmAnalytics", "CrmLeads"],
    }),
    // D10
    getChatThreads: b.query<ChatThread[], { side?: "buyer" | "seller" }>({
      query: (params) => ({ url: "/api/v1/chat/threads", params: clean(params) }),
      transformResponse: (res: Data<{ threads: ChatThread[] }>) => res.data.threads,
      providesTags: ["Chat"],
    }),
    openChatThread: b.mutation<ChatThread, string>({
      query: (leadId) => ({ url: "/api/v1/chat/threads", method: "POST", body: { leadId } }),
      transformResponse: unwrap,
      invalidatesTags: ["Chat"],
    }),
    getChatMessages: b.query<ChatMessage[], string>({
      query: (id) => ({ url: `/api/v1/chat/threads/${id}/messages` }),
      transformResponse: (res: Data<{ messages: ChatMessage[] }>) => res.data.messages,
      providesTags: (_r, _e, id) => [{ type: "Chat", id }],
    }),
    sendChatMessage: b.mutation<ChatMessage, { threadId: string; text: string }>({
      query: ({ threadId, text }) => ({ url: `/api/v1/chat/threads/${threadId}/messages`, method: "POST", body: { text } }),
      transformResponse: unwrap,
      invalidatesTags: (_r, _e, { threadId }) => ["Chat", { type: "Chat", id: threadId }],
    }),
    markChatRead: b.mutation<unknown, string>({
      query: (id) => ({ url: `/api/v1/chat/threads/${id}/read`, method: "POST" }),
      invalidatesTags: ["Chat"],
    }),
    // §17 — team accounts
    getCrmAccounts: b.query<CrmAccount[], void>({
      query: () => ({ url: "/api/v1/crm/accounts" }),
      transformResponse: (res: Data<{ accounts: CrmAccount[] }>) => res.data.accounts,
    }),
    getInvitePreview: b.query<{ sellerName: string; role: string; expiresAt: string; status: string }, string>({
      query: (token) => ({ url: `/api/v1/crm/team/invites/${encodeURIComponent(token)}` }),
      transformResponse: unwrap,
    }),
    acceptInvite: b.mutation<{ account: CrmAccount }, string>({
      query: (token) => ({ url: `/api/v1/crm/team/invites/${encodeURIComponent(token)}/accept`, method: "POST" }),
      transformResponse: unwrap,
    }),
    leaveTeam: b.mutation<{ left: boolean }, void>({
      query: () => ({ url: "/api/v1/crm/team/leave", method: "POST" }),
      transformResponse: unwrap,
    }),
    // A9 — buyer enquiries (live since 6 Dec)
    getMyEnquiries: b.query<{ enquiries: BuyerEnquiry[]; nextCursor: string | null }, { cursor?: string; limit?: number; channel?: string }>({
      query: (params) => ({ url: "/api/v1/users/me/enquiries", params: clean(params) }),
      transformResponse: unwrap,
      providesTags: ["Enquiries"],
    }),
    // B4
    getMyProjects: b.query<MyProject[], void>({
      query: () => ({ url: "/api/v1/projects/mine" }),
      transformResponse: (res: Data<{ projects: MyProject[] }>) => res.data.projects,
      providesTags: ["MyProjects"],
    }),
  }),
})

export const {
  useGetCrmLeadsFullQuery,
  useLazyGetCrmLeadsFullQuery,
  useGetCrmSummaryFullQuery,
  usePatchCrmLeadMutation,
  useGetLeadTasksQuery,
  useAddLeadTaskMutation,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useGetTasksQuery,
  useGetTagsQuery,
  useCreateTagMutation,
  useUpdateTagMutation,
  useDeleteTagMutation,
  useGetStagesFullQuery,
  useCreateStageMutation,
  useUpdateStageMutation,
  useReorderStagesMutation,
  useDeleteStageMutation,
  useGetFieldsQuery,
  useCreateFieldMutation,
  useUpdateFieldMutation,
  useReorderFieldsMutation,
  useDeleteFieldMutation,
  useGetViewsQuery,
  useCreateViewMutation,
  useDeleteViewMutation,
  useGetReplyTemplatesQuery,
  useCreateReplyTemplateMutation,
  useUpdateReplyTemplateMutation,
  useDeleteReplyTemplateMutation,
  useWhatsappLinkMutation,
  useGetRulesQuery,
  useCreateRuleMutation,
  useUpdateRuleMutation,
  useDeleteRuleMutation,
  useGetRuleRunsQuery,
  useGetTeamQuery,
  useInviteMemberMutation,
  useRevokeInviteMutation,
  useUpdateMemberMutation,
  useRemoveMemberMutation,
  useGetCrmSettingsQuery,
  useUpdateCrmSettingsMutation,
  useAddCoBrokerMutation,
  useRemoveCoBrokerMutation,
  useBulkLeadsMutation,
  useExportLeadsMutation,
  useGetCrmAnalyticsQuery,
  useGetChatThreadsQuery,
  useOpenChatThreadMutation,
  useGetChatMessagesQuery,
  useSendChatMessageMutation,
  useMarkChatReadMutation,
  useGetMyEnquiriesQuery,
  useGetMyProjectsQuery,
  useGetCrmAccountsQuery,
  useGetInvitePreviewQuery,
  useAcceptInviteMutation,
  useLeaveTeamMutation,
} = crmApi
