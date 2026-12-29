"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { fadeUpVariants, useRevealBelowFold } from "@/hooks/useRevealBelowFold";

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  // Eager on purpose: the bottom margin starts the reveal ~200px early so content is
  // never perceived as stuck-invisible during a normal scroll.
  const { ref, controls } = useRevealBelowFold<HTMLDivElement>({ margin: "0px 0px 200px 0px" });

  return (
    <motion.div
      ref={ref}
      data-reveal=""
      className={className}
      variants={fadeUpVariants}
      initial={false}
      animate={controls}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
