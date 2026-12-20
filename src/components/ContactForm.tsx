"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState<"contact" | "stock_issue" | "abuse">("contact");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          reporterName: name,
          reporterEmail: email,
          subject,
          message,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Could not send your message.");
      }
      setSubmitted(true);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit.");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="bc-card bg-[#E6F5ED] border-[#B6E0C9] p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 text-[#18834B]" aria-hidden="true" />
          <div>
            <h2 className="text-[18px] font-bold text-[#115E36]">
              Message received
            </h2>
            <p className="mt-1 text-[15px] text-[#115E36]">
              Your inquiry or report has been saved to the administrator review
              queue. Note: For urgent blood emergencies, contact your hospital
              directly.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="mt-4 bc-btn-neutral !min-h-[42px] !text-[14px]"
            >
              Send another message
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bc-card-elevated space-y-4 bg-white p-6">
      <div>
        <label htmlFor="c-type" className="mb-1.5 block text-[14px] font-semibold">
          Topic
        </label>
        <select
          id="c-type"
          value={type}
          onChange={(e) =>
            setType(e.target.value as "contact" | "stock_issue" | "abuse")
          }
          className="bc-input"
        >
          <option value="contact">General question / feedback</option>
          <option value="stock_issue">Report outdated or incorrect stock</option>
          <option value="abuse">Report suspected misuse or fake request</option>
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="mb-1.5 block text-[14px] font-semibold">
            Your name
          </label>
          <input
            id="c-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bc-input"
            placeholder="Asha Kumari"
          />
        </div>
        <div>
          <label htmlFor="c-email" className="mb-1.5 block text-[14px] font-semibold">
            Email address
          </label>
          <input
            id="c-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="bc-input"
            placeholder="asha@example.com"
          />
        </div>
      </div>

      <div>
        <label htmlFor="c-subject" className="mb-1.5 block text-[14px] font-semibold">
          Subject
        </label>
        <input
          id="c-subject"
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="bc-input"
          placeholder="Brief summary"
        />
      </div>

      <div>
        <label htmlFor="c-msg" className="mb-1.5 block text-[14px] font-semibold">
          Message
        </label>
        <textarea
          id="c-msg"
          required
          rows={4}
          minLength={10}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="bc-input py-3"
          placeholder="Share details so the pilot administrator can review..."
        />
      </div>

      {error && (
        <p role="alert" className="text-[14px] font-medium text-[#BE2142]">
          {error}
        </p>
      )}

      <button type="submit" disabled={loading} className="bc-btn-primary w-full sm:w-auto">
        {loading ? "Sending..." : "Submit message"}
      </button>
    </form>
  );
}
