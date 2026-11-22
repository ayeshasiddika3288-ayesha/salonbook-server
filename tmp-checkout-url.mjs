import "dotenv/config";
import Stripe from "stripe";

const BASE = "https://salonbook-server-gules.vercel.app";
const CLIENT = "https://salonbook-client-six.vercel.app";

const jar = new Map();
const store = (response) => {
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(";");
    const i = pair.indexOf("=");
    jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
};
const header = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");

const main = async () => {
  const login = await fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: CLIENT },
    body: JSON.stringify({
      email: "customer.test@example.com",
      password: "Customer123",
    }),
  });
  store(login);

  const tokenResponse = await fetch(`${BASE}/api/auth/token`, {
    headers: { Cookie: header(), Origin: CLIENT },
  });
  const { token } = await tokenResponse.json();

  const appointments = await fetch(`${BASE}/api/appointments/my`, {
    headers: { Origin: CLIENT, Authorization: `Bearer ${token}` },
  });
  const list = (await appointments.json()).data || [];
  const target = list.find(
    (item) => item.status === "confirmed" && item.paymentStatus === "unpaid"
  );

  if (!target) {
    console.log("No confirmed unpaid appointment available.");
    return;
  }

  const checkout = await fetch(`${BASE}/api/payments/create-checkout-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: CLIENT,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ appointmentId: target._id }),
  });

  const data = await checkout.json();
  console.log("CHECKOUT:", checkout.status, data?.message);

  const sessionId = data?.data?.sessionId;
  if (!sessionId) return;

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items"],
  });

  console.log("MODE:", session.livemode ? "live" : "test");
  console.log("SUCCESS URL:", session.success_url);
  console.log("CANCEL URL:", session.cancel_url);
  console.log("AMOUNT:", session.amount_total, session.currency);
  console.log("SESSION:", sessionId);
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
