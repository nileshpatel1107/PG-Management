import http from "./http";

export const rentApi = {
  ledger: async (month, pgId) =>
    (await http.get("/rent", { params: { month, pgId: pgId || undefined } }))
      .data.data,
  summary: async () => (await http.get("/rent/summary")).data.data,
  receive: async (payment) =>
    (await http.post("/rent/payments", payment)).data.data,
  setRate: (tenantId, amount) =>
    http.put(`/rent/tenants/${tenantId}/rate`, { amount }),
};
