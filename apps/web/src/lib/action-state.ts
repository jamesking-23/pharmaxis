export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Optional id of a created record, or a redirect target for the client. */
  id?: string;
  redirectTo?: string;
}

export const initialActionState: ActionState = { ok: false };
