#!/bin/bash

echo "🚀 Building MindLab Web App for Production Deployment"
echo "=================================================="

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf dist/
rm -rf .expo/

# Install dependencies if needed
echo "📦 Installing dependencies..."
npm install

# Build the web app
echo "🔨 Building web app..."
npx expo export:web

# Check if build was successful
if [ -d "dist" ]; then
    echo "✅ Build successful! Files ready in 'dist' folder"
    echo ""
    echo "📊 Build size:"
    du -sh dist/
    echo ""
    echo "🌐 Ready for deployment!"
    echo ""
    echo "Next steps:"
    echo "1. For Netlify: Drag the 'dist' folder to netlify.com"
    echo "2. For Vercel: Run 'vercel --prod'"
    echo "3. For EC2: Upload dist contents to your server"
else
    echo "❌ Build failed! Check the output above for errors."
    exit 1
fi