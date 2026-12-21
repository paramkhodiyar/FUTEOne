"use client";

import type { AuthSessionInfo, DemoAccount } from "@futeone/contracts";
import { KeyRound, LogIn } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";

const IS_DEV_UI = process.env.NODE_ENV !== "production";

export default function LoginPage() {
  const router = useRouter();
  const { session, loading, setSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [loadingDemos, setLoadingDemos] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && session) {
      router.replace("/overview");
    }
  }, [loading, session, router]);

  useEffect(() => {
    if (!IS_DEV_UI || !showDevPanel || demoAccounts.length > 0) {
      return;
    }

    let cancelled = false;
    setLoadingDemos(true);
    setDemoError(null);

    apiRequest<DemoAccount[]>("/auth/demo-accounts")
      .then((accounts) => {
        if (!cancelled) {
          setDemoAccounts(accounts);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDemoError("Dev accounts are unavailable. Check your API server and local .env.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDemos(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [showDevPanel, demoAccounts.length]);

  async function performLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setSubmitting(true);

    try {
      const data = await apiRequest<AuthSessionInfo>("/auth/login", {
        method: "POST",
        body: { email: targetEmail.trim(), password: targetPassword },
      });
      setSession(data);
      toast.success(`Signed in as ${data.user.displayName}.`);
      router.replace("/overview");
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not sign in. Please try again.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await performLogin(email, password);
  }

  function handleFillAndLogin(account: DemoAccount) {
    setEmail(account.email);
    setPassword(account.password);
    void performLogin(account.email, account.password);
  }

  return (
    <main className="grid min-h-screen bg-canvas lg:grid-cols-2">
      <section
        aria-label="Futé Services brand visual"
        className="relative hidden overflow-hidden bg-[#1D201C] lg:flex lg:flex-col lg:justify-between lg:p-12"
      >
        <Image
          src="/images/login-geometry.jpg"
          alt="Dark modernist architectural geometric shapes"
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover object-center opacity-75"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#161915]/90 via-[#1D201C]/45 to-[#161915]/70"
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-sage text-sm font-semibold text-[#1D201C]"
          >
            F
          </span>
          <span className="text-sm font-semibold tracking-wide text-white/95">FuteOne</span>
        </div>

        <div className="relative z-10 max-w-md space-y-3">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-sage-soft/80">
            Document Change Intelligence
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-white">Futé Services</h1>
          <p className="text-sm leading-relaxed text-white/75">
            Every project brief revision traced with verifiable evidence, tenant isolation, and
            human approval before downstream release.
          </p>
        </div>

        <p className="relative z-10 text-xs text-white/55">Every change, clearly traced.</p>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-6 flex w-full max-w-md items-center justify-between lg:hidden">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sage-strong text-xs font-semibold text-white"
            >
              F
            </span>
            <div>
              <p className="text-sm font-semibold leading-none text-text-primary">FuteOne</p>
              <p className="mt-0.5 text-[11px] text-text-secondary">Futé Services</p>
            </div>
          </div>
        </div>

        <div className="flex w-full max-w-md flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Sign in</CardTitle>
              <CardDescription>Access your organisation&apos;s FuteOne workspace.</CardDescription>
            </CardHeader>

            <form onSubmit={handleSubmit} noValidate>
              <CardContent className="flex flex-col gap-4">
                {error ? (
                  <div
                    role="alert"
                    className="rounded-md border border-error/40 bg-error-soft px-3 py-2 text-xs font-medium text-error"
                  >
                    {error}
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@organisation.example"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    disabled={submitting}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    disabled={submitting}
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={submitting || !email.trim() || !password}
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  {submitting ? "Signing in..." : "Sign in"}
                </Button>
              </CardContent>
            </form>
          </Card>

          {IS_DEV_UI ? (
            <Card className="bg-surface/90">
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-text-secondary" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold text-text-primary">Dev credentials</p>
                      <p className="text-[11px] text-text-secondary">
                        Local quick login (disabled in production)
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={showDevPanel}
                    onCheckedChange={setShowDevPanel}
                    aria-label="Show dev credentials"
                  />
                </div>

                {showDevPanel ? (
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    {loadingDemos ? (
                      <p className="text-xs text-text-secondary">Loading local demo accounts...</p>
                    ) : demoError ? (
                      <p role="alert" className="text-xs text-error">
                        {demoError}
                      </p>
                    ) : demoAccounts.length === 0 ? (
                      <p className="text-xs text-text-secondary">
                        No demo accounts configured in local .env.
                      </p>
                    ) : (
                      demoAccounts.map((account) => (
                        <div
                          key={account.email}
                          className="flex flex-col gap-2 rounded-md border border-border bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-text-primary">
                                {account.displayName}
                              </span>
                              <Badge variant="neutral">{account.role}</Badge>
                            </div>
                            <p className="mt-0.5 truncate font-mono text-[11px] text-text-secondary">
                              {account.email}
                            </p>
                            <p className="truncate font-mono text-[11px] text-text-secondary">
                              Password: {account.password}
                            </p>
                          </div>

                          <div className="flex shrink-0 gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={submitting}
                              onClick={() => {
                                setEmail(account.email);
                                setPassword(account.password);
                              }}
                            >
                              Fill
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={submitting}
                              onClick={() => handleFillAndLogin(account)}
                            >
                              Login
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </section>
    </main>
  );
}
