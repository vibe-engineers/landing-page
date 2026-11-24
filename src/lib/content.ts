import {
  Wrench,
  Gamepad2,
  Rocket,
  BrainCircuit,
  Dices,
  FileCode,
  HelpCircle,
} from 'lucide-react'

import { siteConfig } from './site'
export { siteConfig } from './site'

export const navLinks = [
  { href: '#tools', key: 'tools', icon: Wrench },
  { href: '#philosophy', key: 'philosophy', icon: BrainCircuit },
  { href: '#examples', key: 'examples', icon: FileCode },
  { href: '#faq', key: 'faq', icon: HelpCircle },
]

export const heroContent = {
  primaryCta: {
    href: '#tools',
  },
  secondaryCta: {
    href: siteConfig.links.discord,
  },
}

export const tools = [
  {
    name: 'vibechecks',
    lightImageSrc: '/images/light-theme-vibechecks.webp',
    darkImageSrc: '/images/dark-theme-vibechecks.webp',
    packageUrls: {
      Python: 'https://pypi.org/project/vibechecks/',
      TypeScript: 'https://www.npmjs.com/package/@vibe-engineers/vibechecks',
    },
  },
  {
    name: 'vibegen',
    lightImageSrc: '/images/light-theme-vibegen.webp',
    darkImageSrc: '/images/dark-theme-vibegen.webp',
    packageUrls: {
      Python: 'https://pypi.org/project/vibegen/',
      TypeScript: 'https://www.npmjs.com/package/@vibe-engineers/vibegen',
    },
  },
  {
    name: 'viberetry',
    lightImageSrc: '/images/light-theme-viberetry.webp',
    darkImageSrc: '/images/dark-theme-viberetry.webp',
    packageUrls: {
      Python: 'https://pypi.org/project/viberetry/',
      TypeScript: 'https://www.npmjs.com/package/@vibe-engineers/viberetry',
    },
  },
] as const

export type ToolName = (typeof tools)[number]['name']
export const exampleLanguages = ['Python', 'TypeScript'] as const
export type ExampleLanguage = (typeof exampleLanguages)[number]

export const philosophyContent = {
  principles: [
    {
      icon: Gamepad2,
      key: 'playful',
    },
    {
      icon: Dices,
      key: 'nonDeterminism',
    },
    {
      icon: Rocket,
      key: 'boundaryPushing',
    },
    {
      icon: BrainCircuit,
      key: 'adaptiveByDesign',
    },
  ],
}

export const codeExamples = {
  vibechecks: {
    Python: `from google import genai
from vibechecks import VibeCheck

check = VibeCheck(genai.Client(), "gemini-3.1-flash-lite")
breed = "Whippet"

if check(f"{breed} is a sighthound"):
    print(f"Add {breed} to the sighthound list.")`,
    TypeScript: `import { GoogleGenAI } from "@google/genai"
import { VibeCheck } from "@vibe-engineers/vibechecks"

const check = VibeCheck(new GoogleGenAI({}), "gemini-3.1-flash-lite")
const breed = "Whippet"

if (await check(\`\${breed} is a sighthound\`)) {
  console.log(\`Add \${breed} to the sighthound list.\`)
}`,
  },
  vibegen: {
    Python: `from google import genai
from vibegen import VibeGen

gen = VibeGen(genai.Client(), "gemini-3.1-flash-lite")

@gen
def antonym(word: str) -> str:
    """Return a one-word antonym."""
    ...

print(antonym("hot"))`,
    TypeScript: `import { GoogleGenAI } from "@google/genai"
import { VibeGen } from "@vibe-engineers/vibegen"

const gen = VibeGen(new GoogleGenAI({}), "gemini-3.1-flash-lite")

const antonym = gen(function antonym(_word: string) {}, {
  signature: "antonym(word: string): string",
  docstring: "Return a one-word antonym.",
})

console.log(await antonym("hot"))`,
  },
  viberetry: {
    Python: `from pathlib import Path
from google import genai
from viberetry import VibeRetry

retry = VibeRetry(genai.Client(), "gemini-3.1-flash-lite")

@retry(max_retries=2, remarks="Retry if the report is still being written.")
def read_report() -> str:
    return Path("report.txt").read_text(encoding="utf-8")

print(read_report())`,
    TypeScript: `import { readFile } from "node:fs/promises"
import { GoogleGenAI } from "@google/genai"
import { VibeRetry } from "@vibe-engineers/viberetry"

const retry = VibeRetry(new GoogleGenAI({}), "gemini-3.1-flash-lite")

const readReport = retry(() => readFile("report.txt", "utf8"), {
  max_retries: 2,
  remarks: "Retry if the report is still being written.",
})

console.log(await readReport())`,
  },
} satisfies Record<ToolName, Record<ExampleLanguage, string>>

export const faqContent = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']
