import Link from "next/link";

export const metadata = { title: "Signed out · os-kit demo" };

export default function SignedOut() {
  return (
    <main className="demo-plain">
      <h1>Signed out</h1>
      <p>This is the demo of the kit; signing out ends nothing real.</p>
      <Link href="/90n/happenings">Back to the demo</Link>
    </main>
  );
}
