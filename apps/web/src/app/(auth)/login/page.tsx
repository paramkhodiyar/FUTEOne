import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sage-strong text-xs font-semibold text-white"
            >
              B
            </span>
            <span className="text-sm font-semibold text-text-primary">Briefline</span>
          </div>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>
            Authentication and tenant sessions are implemented in Phase 1.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="you@organisation.example" disabled />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" placeholder="••••••••" disabled />
          </div>
        </CardContent>
        <CardFooter className="flex-col items-stretch gap-2">
          <Button type="button" disabled>
            Sign in (Phase 1)
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/overview">Back to foundation overview</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
