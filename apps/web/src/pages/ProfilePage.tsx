import { LogOut } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { changePassword, getMe, logoutUser, updateProfile } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuthStore } from "@/store/authStore";
import { useUiStore } from "@/store/uiStore";

const CHANNELS = [
  ["email", "Email"],
  ["sms", "SMS"],
  ["push", "Push"],
] as const;

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const addToast = useUiStore((state) => state.addToast);
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [channels, setChannels] = useState<string[]>(user?.notifyChannels ?? ["in_app"]);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  useEffect(() => {
    getMe()
      .then((me) => {
        setUser(me);
        setFullName(me.fullName ?? "");
        setPhone(me.phone ?? "");
        setChannels(me.notifyChannels ?? ["in_app"]);
      })
      .catch(() => undefined);
  }, [setUser]);

  async function run(event: FormEvent, action: () => Promise<unknown>, success: string) {
    event.preventDefault();
    try {
      await action();
      addToast({ tone: "success", message: success });
    } catch (error) {
      addToast({ tone: "error", message: errorMessage(error) });
    }
  }

  return (
    <PageContainer narrow>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">Your workspace</p>
      <h1 className="mb-5 mt-2 text-3xl font-black text-ink">Profile</h1>
      <div className="grid gap-4">
        <Card className="p-5">
          <form
            className="grid gap-4"
            onSubmit={(e) =>
              run(e, async () => setUser(await updateProfile({ fullName: fullName || undefined, phone, notifyChannels: channels })), "Profile saved")
            }
          >
            <h2 className="font-bold text-ink">Account details</h2>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} aria-label="Full name" placeholder="Full name" />
            <Input value={user?.email ?? ""} readOnly aria-label="Email" className="bg-slate-50" />
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="Phone" placeholder="Phone" />
            <fieldset className="grid gap-2">
              <legend className="mb-1 font-bold text-ink">Notifications</legend>
              <p className="text-sm text-slate-500">
                In-app alerts are always on. Email, SMS and push are saved as preferences but are not delivered yet.
              </p>
              {CHANNELS.map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={channels.includes(value)}
                    onChange={(e) => setChannels((all) => (e.target.checked ? [...all, value] : all.filter((c) => c !== value)))}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <Button type="submit" className="w-fit">
              Save profile
            </Button>
          </form>
        </Card>
        <Card className="p-5">
          <form
            className="grid gap-4"
            onSubmit={(e) =>
              run(
                e,
                async () => {
                  await changePassword(current, next);
                  setCurrent("");
                  setNext("");
                },
                "Password updated",
              )
            }
          >
            <h2 className="font-bold text-ink">Change password</h2>
            <Input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Current password" aria-label="Current password" autoComplete="current-password" />
            <Input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} placeholder="New password (8+ characters, letters and numbers)" aria-label="New password" autoComplete="new-password" />
            <Button type="submit" className="w-fit">
              Update password
            </Button>
          </form>
        </Card>
        <Card className="border-red-200 bg-red-50/40 p-5">
          <Button
            variant="danger"
            icon={<LogOut className="size-4" />}
            onClick={async () => {
              await logoutUser();
              navigate("/");
            }}
          >
            Logout
          </Button>
        </Card>
      </div>
    </PageContainer>
  );
}
