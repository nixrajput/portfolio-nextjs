"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useCountUp } from "@/hooks/useCountUp";
import { fadeUpVariants, useRevealBelowFold } from "@/hooks/useRevealBelowFold";

/**
 * A single About stat that counts up from 0 when it scrolls into view. The
 * count duration scales with the number's magnitude (see useCountUp), so small
 * and large stats feel consistent. A trailing "+" is kept for values >= 100.
 */
export function AnimatedStat({
  value,
  label,
  delay = 0,
}: {
  value: number;
  label: string;
  delay?: number;
}) {
  // Shows the real value until it is about to be revealed; then counts up once the reveal settles.
  const [entered, setEntered] = useState(false);
  const [armed, setArmed] = useState(false);
  const count = useCountUp(value, armed);
  const { ref, controls } = useRevealBelowFold<HTMLDivElement>(
    { amount: 0.6 },
    () => setEntered(true),
    () => setArmed(true),
  );
  const shown = entered ? count : value;
  const display = value >= 100 ? `${shown}+` : `${shown}`;

  return (
    <motion.div
      ref={ref}
      data-reveal=""
      variants={fadeUpVariants}
      initial={false}
      animate={controls}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
      className="flex flex-col items-center gap-1 px-2 py-2 text-center sm:px-4"
    >
      <span className="gradient-text text-3xl font-bold tabular-nums sm:text-4xl md:text-5xl">
        {display}
      </span>
      <span className="text-muted text-xs sm:text-sm">{label}</span>
    </motion.div>
  );
}
