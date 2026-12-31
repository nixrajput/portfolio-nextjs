import { TextEffect } from "@/components/motion/TextEffect";
import { SubmitTestimonialModal } from "@/components/testimonials/SubmitTestimonialModal";
import { readingTime, Voice, type VoiceView } from "@/components/testimonials/Voice";
import { VoicesMotion } from "./VoicesMotion";
import "@/styles/voices.css";

// Runs as the page arrives, long before the voices have their script.
const NOTE_MOVES =
  "window.voicesMoved=false;" +
  "['wheel','touchstart','keydown','pointerdown'].forEach(function(t){" +
  "addEventListener(t,function(){window.voicesMoved=true},{capture:true,passive:true,once:true})})";

/** The testimonials, one voice at a time, and the button that opens the form. */
export function Testimonials({ items, n }: { items: (VoiceView & { id: string })[]; n?: string }) {
  return (
    <section id="testimonials">
      <script dangerouslySetInnerHTML={{ __html: NOTE_MOVES }} />
      <div className="wrap">
        <header className="head rise">
          <p className="label">
            <span>
              <b>{n}</b>Testimonials
            </span>
            <i />
          </p>
          <h2>
            <TextEffect kind="level">What people say</TextEffect>
          </h2>
        </header>

        {items.length > 0 ? (
          <VoicesMotion
            voices={items.map((item) => ({
              id: item.id,
              name: item.name,
              seconds: readingTime(item.content),
              voice: <Voice voice={item} />,
            }))}
          />
        ) : (
          <div className="no-voices rise">
            <p>No testimonials yet.</p>
            <p>Know me from school, work, or life? Be the first to share.</p>
          </div>
        )}

        <p className="more">
          <SubmitTestimonialModal>
            <button type="button" className="btn lit primary">
              Share your experience
            </button>
          </SubmitTestimonialModal>
        </p>
      </div>
    </section>
  );
}
