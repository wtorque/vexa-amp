This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

Install the frontend and API dependencies:

```bash
npm install
npm --prefix api install
```

Start both the API (`localhost:3001`) and website (`localhost:3000`) together:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Discord activity

When a track is playing, the API can push a Discord Rich Presence update so your friends see what you are listening to.

1. Create a Discord application in the developer portal and copy its application ID.
2. Add it to your local `.env` file in the `api/` folder:

```bash
DISCORD_CLIENT_ID=your_discord_application_id
FRONTEND_URL=http://localhost:3000
```

3. Optional: add custom image assets and set `DISCORD_LARGE_IMAGE_KEY` if you want the status card to use a branded art asset.

The app automatically clears the Discord status when playback stops or the current track is cleared.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
