import { handleApiRequest } from '../_lib/router.mjs';

export function onRequest(context) {
  return handleApiRequest(context.request, context.env);
}
