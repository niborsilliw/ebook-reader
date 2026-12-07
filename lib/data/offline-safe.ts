import type { Result } from "./actions";

type Actions = Record<string, unknown>;

/**
 * The server actions, but a call that can't reach the server (no connection)
 * resolves to { error } with `message` instead of throwing, so callers show
 * their usual "Couldn't save…" with the reason, and nothing is left hanging.
 */
export function offlineSafe<T extends Actions>(actions: T, message: string): T {
  return new Proxy(actions, {
    get(target, key) {
      const fn = target[key as string];
      if (typeof fn !== "function") return fn;
      return (...args: unknown[]) =>
        Promise.resolve()
          .then(() => fn(...args))
          .catch((err: unknown): Result<never> => {
            console.warn("server unreachable", key, err);
            return { data: null, error: { message } };
          });
    },
  });
}
