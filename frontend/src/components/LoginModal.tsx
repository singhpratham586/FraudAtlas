import { useRef, useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { X, ArrowRight } from "lucide-react";
export function LoginModal({
  close,
  success = close,
}: {
  close: () => void;
  success?: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const { signIn } = useAuth();
  const [create, change] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  async function submit(data?: object) {
    wait(true);
    fail("");
    try {
      await signIn(data ? (create ? "register" : "login") : "demo", data);
      success();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog className="login" ref={modal} onCancel={close}>
      <button className="icon dismiss" onClick={close} aria-label="Close">
        <X />
      </button>
      <img width="40" src="/favicon.svg" alt="" />
      <h2>{create ? "Create your account" : "Sign in to FraudAtlas"}</h2>
      <p>
        Use a password unique to FraudAtlas. All payments in this demo are
        synthetic.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(Object.fromEntries(new FormData(e.currentTarget)));
        }}
      >
        {create && (
          <label>
            Display name
            <input
              required
              name="full_name"
              maxLength={72}
              autoComplete="nickname"
            />
          </label>
        )}
        <label>
          Email address
          <input type="email" required name="email" autoComplete="email" />
        </label>
        <label>
          FraudAtlas password
          <input
            type="password"
            required
            minLength={12}
            maxLength={128}
            placeholder="At least 12 characters"
            name="password"
            autoComplete={create ? "new-password" : "current-password"}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {create ? "Create account" : "Sign in"} <ArrowRight />
        </button>
      </form>
      <button
        className="link"
        onClick={() => {
          change(!create);
          fail("");
        }}
      >
        {create ? "Already registered? Sign in" : "Create a free account"}
      </button>
      <button disabled={busy} onClick={() => submit()} className="secondary">
        Continue as demo analyst
      </button>
    </dialog>
  );
}
