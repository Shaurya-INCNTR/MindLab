# Deploy to Vercel

## Quick Deploy
1. Install Vercel CLI: `npm install -g vercel`
2. Run: `npx expo export:web`
3. Run: `vercel --prod`
4. Follow the prompts

## Auto-Deploy Setup
1. Push code to GitHub
2. Go to [vercel.com](https://vercel.com)
3. Import your GitHub repository
4. Set build settings:
   - **Framework**: Other
   - **Build Command**: `npx expo export:web`
   - **Output Directory**: `dist`
5. Deploy!

Your site will be at: `https://your-app.vercel.app`