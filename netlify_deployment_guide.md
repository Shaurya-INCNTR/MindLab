# Deploy React Native Web App to Netlify

## Step 1: Build for Production
```bash
# In your project directory
npx expo export:web

# This creates a 'dist' folder with your built website
```

## Step 2: Deploy to Netlify

### Option A: Drag & Drop (Easiest)
1. Go to [netlify.com](https://netlify.com)
2. Sign up/login with GitHub
3. Drag the `dist` folder to the deploy area
4. Your site will be live at `https://your-site-name.netlify.app`

### Option B: GitHub Integration (Recommended)
1. Push your code to GitHub
2. Connect Netlify to your GitHub repo
3. Set build settings:
   - **Build command**: `npx expo export:web`
   - **Publish directory**: `dist`
4. Auto-deploys on every commit!

## Step 3: Environment Configuration
Create `netlify.toml` in your project root:

```toml
[build]
  command = "npx expo export:web"
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200

[build.environment]
  NODE_VERSION = "18"
```

## Step 4: Update API Configuration
Update your `config/apiConfig.js` for production:

```javascript
const getApiBaseUrl = () => {
  if (Platform.OS === 'web') {
    // Use your EC2 server for production web
    return 'http://YOUR_DEV_SERVER_IP';
  }
  // Keep existing mobile config
  return 'http://YOUR_DEV_SERVER_IP';
};
```

Your website will be available at: `https://your-chosen-name.netlify.app`