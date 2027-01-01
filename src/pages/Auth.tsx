import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { PRO } from "@/lib/pro";
import { Receipt, LogIn, UserPlus, MailCheck } from "lucide-react";

const NEXT_STEPS = [
  "We email you a link. Tap it to confirm your address.",
  "Upload a store receipt, as a photo or a PDF.",
  "Set your sell prices to see what you keep on each item.",
];

export default function Auth() {
  // "Start free" on the landing page links here with ?mode=signup, so new people see Create Account first.
  const [isLogin, setIsLogin] = useState(() => new URLSearchParams(window.location.search).get("mode") !== "signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  /** The address a confirmation link was sent to. Set once sign-up has worked. */
  const [sentTo, setSentTo] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();
  const { session } = useAuth();

  useEffect(() => {
    if (session) navigate("/app", { replace: true });
  }, [session, navigate]);

  useEffect(() => {
    const before = document.title;
    document.title = isLogin ? "Sign in | VendingTrackr" : "Start free | VendingTrackr";
    return () => { document.title = before; };
  }, [isLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (isLogin) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        toast({ title: "Login failed", description: error.message, variant: "destructive" });
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) {
        toast({ title: "Sign up failed", description: error.message, variant: "destructive" });
      } else if (!data.session) {
        // No session yet means the address has to be confirmed first, so say so where it can't be missed.
        setSentTo(email);
      }
    }
    setLoading(false);
  };

  const handleForgotPassword = async () => {
    if (!email) {
      toast({ title: "Enter your email first", variant: "destructive" });
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Check your email", description: "Password reset link sent." });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-sm border-0 shadow-xl">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary">
            {sentTo ? <MailCheck className="h-7 w-7 text-primary-foreground" /> : <Receipt className="h-7 w-7 text-primary-foreground" />}
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">
            {sentTo ? "Check your email" : isLogin ? "VendingTrackr" : "Create your free account"}
          </CardTitle>
          <CardDescription className={isLogin || sentTo ? undefined : "text-base font-medium text-foreground"}>
            {sentTo
              ? <>We sent a link to <span className="font-medium text-foreground break-all">{sentTo}</span>.</>
              : isLogin ? "Receipts & Profit Tracker" : `${PRO.freeReceipts} receipts free. No credit card required.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sentTo ? (
            <div className="space-y-4 text-sm">
              <ol className="list-decimal space-y-2 pl-5">
                <li>Tap the link in that email to confirm your address. It opens VendingTrackr, signed in.</li>
                <li>Upload a store receipt, as a photo or a PDF.</li>
                <li>Set your sell prices to see what you keep on each item.</li>
              </ol>
              <p className="text-muted-foreground">
                You have {PRO.freeReceipts} receipts free, and no card is needed. Nothing in a few minutes? Look in spam,
                or{" "}
                <button type="button" onClick={() => setSentTo("")} className="font-medium text-primary underline underline-offset-2">
                  try a different email
                </button>
                .
              </p>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={isLogin ? "current-password" : "new-password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                  {!isLogin && <p className="text-xs text-muted-foreground">At least 6 characters.</p>}
                </div>
                <Button type="submit" className="w-full gap-2" disabled={loading}>
                  {isLogin ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {loading ? "Loading..." : isLogin ? "Sign In" : "Create Account"}
                </Button>
              </form>

              {!isLogin && (
                <div className="mt-5 rounded-lg bg-muted p-4 text-sm">
                  <p className="font-medium">What happens next</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
                    {NEXT_STEPS.map((step) => <li key={step}>{step}</li>)}
                  </ol>
                  <p className="mt-3 text-muted-foreground">
                    ${PRO.price}/month after your {PRO.freeReceipts} free receipts, and only if you choose Pro.{" "}
                    <Link to="/pricing" className="font-medium text-primary underline underline-offset-2">See pricing</Link>
                  </p>
                </div>
              )}

              <div className="mt-4 flex flex-col gap-2 text-center text-sm">
                {isLogin && (
                  <button onClick={handleForgotPassword} className="text-muted-foreground hover:text-primary transition-colors">
                    Forgot password?
                  </button>
                )}
                <button onClick={() => setIsLogin(!isLogin)} className="text-muted-foreground hover:text-primary transition-colors">
                  {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
                </button>
              </div>
            </>
          )}
          <p className="mt-4 text-center text-sm">
            <Link to="/" className="text-muted-foreground hover:text-primary transition-colors">Back to the home page</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
