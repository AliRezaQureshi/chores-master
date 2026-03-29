// ============================================================
// Login view
// ============================================================
import { signInWithGoogle } from "../auth.js";
import { showToast }        from "../components/toast.js";

export function mount() {
  const btn = document.getElementById("btn-google-signin");
  if (btn) {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = "Signing in…";
      try {
        await signInWithGoogle();
      } catch (err) {
        showToast("Sign-in failed. Please try again.", "error");
        btn.disabled    = false;
        btn.textContent = "Continue with Google";
      }
    });
  }
}

export function unmount() {}
