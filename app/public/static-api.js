/*
 * In-browser stand-in for the MonetizeIQ API, used by the static live demo (GitHub Pages, artifacts).
 * It answers the same routes as the server from a data snapshot, using the same engine and the same
 * approval rules, so the static demo and the running app behave identically. Decisions are kept in
 * memory for the visit only.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.MIQStatic = factory(root.MIQ);
})(typeof self !== 'undefined' ? self : this, function (MIQ) {
  'use strict';

  function fail(status, code, message) { const e = new Error(message); e.status = status; e.code = code; throw e; }

  function createStaticApi(data) {
    const accounts = data.accounts, byId = new Map(accounts.map(a => [a.id, a]));
    const cats = new Map(data.catalog.categories.map(c => [c.id, c]));
    const pricing = data.catalog.pricing, decisions = [], audit = [];

    function detail(id) {
      const a = byId.get(id); if (!a) fail(404, 'unknown_account', 'No account "' + id + '".');
      const C = cats.get(a.categoryId), P = MIQ.defaults(C, pricing);
      return { account: a, owner: data.owners.find(o => o.id === a.ownerId) || null, profile: MIQ.profile(C, a),
        bills: MIQ.calc(a, C, P, pricing).rev, recommendation: MIQ.recommend(a, C, P, pricing) };
    }

    async function request(path, opts) {
      const method = (opts && opts.method) || 'GET', url = new URL(path, 'http://static.local'), p = url.pathname;
      let m;
      if (method === 'GET' && p === '/api/health') return { ok: true, name: 'MonetizeIQ', mode: 'static', slack: false, demoToday: data.demoToday };
      if (method === 'GET' && p === '/api/catalog') return data.catalog;
      if (method === 'GET' && p === '/api/owners') return data.owners;
      if (method === 'GET' && p === '/api/accounts') {
        const c = url.searchParams.get('category');
        if (c && !cats.has(c)) fail(404, 'unknown_category', 'No category "' + c + '".');
        return c ? accounts.filter(a => a.categoryId === c) : accounts;
      }
      if (method === 'GET' && (m = p.match(/^\/api\/accounts\/([^/]+)\/events$/))) { const id = decodeURIComponent(m[1]); detail(id); return data.events[id] || []; }
      if (method === 'GET' && (m = p.match(/^\/api\/accounts\/([^/]+)\/recommendation$/))) {
        const d = detail(decodeURIComponent(m[1]));
        audit.push({ at: new Date().toISOString(), action: d.recommendation.status === 'ok' ? 'recommendation_shown' : 'recommendation_withheld', accountId: d.account.id });
        return d.recommendation;
      }
      if (method === 'GET' && (m = p.match(/^\/api\/accounts\/([^/]+)$/))) return detail(decodeURIComponent(m[1]));
      if (method === 'POST' && p === '/api/decisions') {
        const body = JSON.parse((opts && opts.body) || '{}'), { accountId, model, approverId } = body;
        if (!accountId || !MIQ.MODELS.includes(model) || !approverId) fail(400, 'bad_request', 'accountId, model and approverId are required.');
        const d = detail(accountId);
        if (!data.owners.find(o => o.id === approverId)) fail(400, 'unknown_approver', 'No owner "' + approverId + '".');
        const chk = MIQ.approvalCheck(d, model, approverId);
        if (chk) { audit.push({ at: new Date().toISOString(), action: 'approval_refused', accountId, detail: { reason: chk.auditReason } }); fail(chk.status, chk.code, chk.message); }
        const key = body.idempotencyKey || accountId + ':' + model + ':' + approverId;
        const existing = decisions.find(x => x.idempotencyKey === key);
        if (existing) return { decision: existing, created: false, note: 'Billing is unchanged; a billing platform can pick this up.' };
        const decision = { id: decisions.length + 1, idempotencyKey: key, accountId, model, approverId, createdAt: new Date().toISOString() };
        decisions.push(decision); audit.push({ at: decision.createdAt, action: 'decision_recorded', accountId, detail: { model } });
        return { decision, created: true, note: 'Billing is unchanged; a billing platform can pick this up. (In-browser demo: decisions last for this visit only.)' };
      }
      if (method === 'GET' && p === '/api/decisions') return decisions.slice().reverse();
      if (method === 'GET' && p === '/api/audit') return audit.slice().reverse();
      fail(404, 'not_found', 'No API route ' + method + ' ' + p + '.');
    }
    return { request };
  }

  let ready = null;
  /** Browser entry point: loads data.json once, then answers requests. */
  function request(path, opts) {
    if (!ready) ready = fetch((typeof self !== 'undefined' && self.MIQ_STATIC_DATA) || 'data.json').then(r => r.json()).then(createStaticApi);
    return ready.then(api => api.request(path, opts));
  }
  return { createStaticApi, request };
});
