import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <AlertTriangle className="w-12 h-12 text-warning mx-auto mb-4" />
        <h1 className="mb-2 text-3xl font-bold text-foreground">404</h1>
        <p className="mb-4 text-sm text-muted-foreground">Page not found</p>
        <Link to="/dashboard" className="text-xs text-primary hover:underline">
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
};

export default NotFound;