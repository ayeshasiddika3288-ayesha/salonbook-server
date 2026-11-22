import "dotenv/config";

const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const form = new URLSearchParams();
form.set("key", process.env.IMGBB_API_KEY);
form.set("image", png);

const response = await fetch("https://api.imgbb.com/1/upload", {
  method: "POST",
  body: form,
});

const text = await response.text();
console.log("STATUS:", response.status);
console.log("BODY:", text.slice(0, 500));
console.log("KEY LENGTH:", process.env.IMGBB_API_KEY?.length ?? 0);
