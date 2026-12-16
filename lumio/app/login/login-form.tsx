"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SITE } from "@/lib/site";
import { signIn, type SignInState } from "@/app/actions";

export function LoginForm() {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(signIn, {});
  // React empties a form after its action runs. Holding the email here keeps it for the next try.
  const [email, setEmail] = useState("");
  const password = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.error) password.current?.focus();
  }, [state]);

  const described = state.error ? "sign-in-error" : undefined;

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="font-medium">Email</label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!state.error}
          aria-describedby={described}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="font-medium">Password</label>
        <Input
          ref={password}
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={!!state.error}
          aria-describedby={described}
        />
      </div>
      {state.error && (
        <p id="sign-in-error" role="alert" className="flex items-start gap-2 font-medium text-destructive">
          <CircleAlert className="mt-0.5" />
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {pending ? "Signing in" : "Sign in"}
      </Button>
      <p className="text-[0.9375rem] text-muted-foreground">
        Can&apos;t sign in? Email{" "}
        <a href={`mailto:${SITE.email}`} className="inline-flex min-h-11 items-center font-medium text-primary-deep underline underline-offset-4 [overflow-wrap:anywhere]">
          {SITE.email}
        </a>
      </p>
    </form>
  );
}
