'use client'

import { FC, useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { useEntranceMotion } from '@/hooks/use-entrance-motion'

interface MotionSectionProps {
  children: React.ReactNode
  delay?: number
  id?: string
  className?: string
}

/**
 * Animates content into view with a fade and slide effect once it enters the viewport.
 *
 * @param props - The section configuration including children, delay, and optional id.
 * @returns An animated motion section element.
 */
const MotionSection: FC<MotionSectionProps> = ({
  children,
  delay = 0.15,
  id,
  className,
}) => {
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true })
  const entranceMotion = useEntranceMotion()
  const visible = !entranceMotion || isInView

  return (
    <motion.section
      id={id}
      className={className}
      ref={ref}
      initial={false}
      animate={{ opacity: visible ? 1 : 0, y: visible ? 0 : 20 }}
      transition={
        entranceMotion && isInView ? { duration: 0.5, delay } : { duration: 0 }
      }
    >
      {children}
    </motion.section>
  )
}

export default MotionSection
