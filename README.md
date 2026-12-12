# Johnson Family Super Bowl Enhanced

A Next.js web application for managing a family Super Bowl betting pool with historical tracking and real-time scoring.

## Project Overview

The **Johnson Family Super Bowl Enhanced** application allows family members to submit predictions for Super Bowl games and tracks scores across multiple years (2020-2026). Users can place bets on prop questions, predict team scores, and compete for the best overall predictions.

See [release 1 implementation and rehearsal](docs/release-1.md) for season configuration, archive review, settlement rules, and local tests. Entries stay closed until an approved season window is configured.

## Key Features

- **Entry Form**: Submit predictions for Super Bowl prop bets, team scores, and tiebreakers
- **Big Board**: View all entries and scoring results in an organized table format
- **Prop Bet Board**: Track specific prop bet results and winners
- **Multi-year Support**: Access historical data from Super Bowls 2020-2026
- **AWS Integration**: Secure data storage using DynamoDB with AWS SDK
- **Responsive Design**: Mobile-friendly interface built with Tailwind CSS and DaisyUI

## Technical Stack

- **Frontend**: Next.js 16 with React 19, TypeScript
- **State Management**: MobX for reactive form state management
- **Styling**: Tailwind CSS with DaisyUI component library
- **Database**: AWS DynamoDB for scalable data storage
- **Deployment**: AWS Amplify for simplified hosting and CI/CD
- **Development Tools**: ESLint, TypeScript for code quality and type safety

## Getting Started

### Prerequisites
- Node.js 22 installed (matches CI and Amplify)
- AWS account with configured credentials
- AWS CLI installed and configured: `aws configure`

### Local Development

1. Clone the repository:
```bash
git clone <repository-url>
cd johnson-family-superbowl-enhanced
```

2. Install dependencies:
```bash
npm ci
```

3. Copy environment variables:
```bash
cp .env.example .env.local
# Edit .env.local with your local settings
```

4. Start the development server:
```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) in your browser

### Deploying

Amplify (app `d1q9esmhgzinhg`, us-west-1) builds on every push:

- push `stage` → https://stage.johnsonfamilysuperbowl.com (stage tables)
- merge to `main` → https://johnsonfamilysuperbowl.com

The Amplify console sets `SUPERBOWL_ENTRIES_TABLE=SuperBowlEntries-stage` and `WINNING_ENTRY_TABLE=WinningEntry-stage` for every branch, and `main` overrides them with `SuperBowlEntries` and `WinningEntry`, so any new branch points at the stage tables. The build runs `npm test`, and `scripts/write-runtime-env.sh` fails the build if `main` would use the stage tables or any other branch would use production's. Each branch also needs its own `HOST_ADMIN_TOKEN`.

Generate tokens with `openssl rand -hex 24`. The host enters the token once on `/admin-live`; without it, results can't be saved.

Rehearse locally against DynamoDB Local with the commands in [docs/release-1.md](docs/release-1.md#verification).

Never run `sst remove`: SST is gone, and its old state may still claim the domain's DNS records.

## Project Structure

```
src/
├── app/
│   ├── components/     # Reusable UI components
│   ├── api/           # API routes for data operations
│   ├── big_board/     # Big board page and components
│   └── propbetboard/  # Prop bet board page
├── data/
│   ├── formdata.ts    # Question data and types
│   ├── form-context.ts # MobX store for form state
│   └── index.ts       # DynamoDB operations
```

## Contributing

1. Create a feature branch for your changes
2. Follow TypeScript best practices and existing code style
3. Run `npm test`, `npm run lint:check` and `npm run type-check` before submitting

## License

Private family project - not for public distribution.
