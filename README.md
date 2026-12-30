# Bytewise

[![CI](https://github.com/mbrown3321/bytewise/actions/workflows/ci.yml/badge.svg)](https://github.com/mbrown3321/bytewise/actions/workflows/ci.yml)

**Live site:** https://bytewise-rouge.vercel.app

Learn computer science and software development fundamentals through short lessons and hands-on exercises that run in your browser. Sign in to save progress, keep a streak, and earn badges.

## Tracks

- **Foundations**: for complete beginners. Covers what a program is, variables, control flow, functions, collections, working with data, debugging, git, and a small project to finish.
- **CS for Working Devs**: for self-taught developers filling gaps. Covers Big-O, data structures and algorithms, memory, git internals, and testing.

## Stack

- [Next.js](https://nextjs.org) (App Router) with TypeScript and Tailwind CSS
- [Supabase](https://supabase.com) for Postgres and authentication
- Lessons written in MDX, stored in `content/`
- In-browser code execution: JavaScript in a Web Worker, Python with [Pyodide](https://pyodide.org)

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and keys
npm run dev
```

Open http://localhost:3000.

## Project tracking

Work is planned in Linear (project **Bytewise**, issue keys `MAT-*`). Commits reference their issue, for example `MAT-96: load lessons from content/`.
