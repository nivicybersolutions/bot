import fs from 'fs';
import path from 'path';

const pagesDir = path.join(process.cwd(), 'src', 'pages');

const processDirectory = (dir) => {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      processDirectory(fullPath);
    } else if (fullPath.endsWith('.tsx')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      
      if (content.match(/<DashboardLayout/)) {
        console.log('Fixing:', fullPath);
        
        // Remove import
        content = content.replace(/import\s+{\s*DashboardLayout\s*}\s+from\s+.*?;\r?\n/g, '');
        
        // Replace wrapper start
        content = content.replace(/<DashboardLayout[^>]*>/g, '<div className="space-y-4 w-full h-full">');
        
        // Replace wrapper end
        content = content.replace(/<\/DashboardLayout>/g, '</div>');
        
        // Clean up redundant internal divs
        content = content.replace(/<div className="space-y-[0-9]+ animate-slide-in">/g, '<div className="space-y-4 w-full">');
        
        fs.writeFileSync(fullPath, content, 'utf8');
      }
    }
  }
};

processDirectory(pagesDir);
console.log("Cleanup complete!");
