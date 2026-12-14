import {onRequestPost} from '../functions/api/audit/submit.js';
import {onRequestGet as batches} from '../functions/api/audit/batches.js';
import {onRequestPatch} from '../functions/api/audit/findings.js';
import {onRequestGet as exportAudit} from '../functions/api/audit/export.js';
import {onRequestPost as manageTaskLinks} from '../functions/api/audit/task-links.js';
import {onRequestPost as githubOutput} from '../functions/api/audit/github.js';
import {methodNotAllowed} from '../functions/api/audit/_lib/http.js';
const handlers = {
 '/api/audit/task-links': ['POST', manageTaskLinks],
 '/api/audit/github': ['POST', githubOutput],
 '/api/audit/submit': ['POST', onRequestPost],
 '/api/audit/batches': ['GET', batches],
 '/api/audit/findings': ['PATCH', onRequestPatch],
 '/api/audit/export': ['GET', exportAudit],
};
export default {
 fetch(request, env) {
  const route = handlers[new URL(request.url).pathname];
  if (!route) return env.ASSETS.fetch(request);
  if(request.method !== route[0]) return methodNotAllowed([route[0]]);
  return route[1]({request,env});
 }
};
