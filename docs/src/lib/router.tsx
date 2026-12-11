import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

interface RouterContextValue {
  pathname: string;
  search: string;
  hash: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

const BASE_PREFIX = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");

export function stripBasePath(fullPathname: string): string {
  if (BASE_PREFIX && fullPathname.startsWith(BASE_PREFIX)) {
    const stripped = fullPathname.slice(BASE_PREFIX.length);
    return stripped.startsWith("/") ? stripped : `/${stripped}`;
  }
  return fullPathname || "/";
}

export function withBasePath(appPath: string): string {
  if (!appPath.startsWith("/")) return appPath;
  return `${BASE_PREFIX}${appPath}`;
}

function readLocation() {
  if (typeof window === "undefined") {
    return { pathname: "/", search: "", hash: "" };
  }
  return {
    pathname: stripBasePath(window.location.pathname),
    search: window.location.search,
    hash: window.location.hash,
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(readLocation);

  useEffect(() => {
    const onPopState = () => setLoc(readLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback(
    (to: string, options?: { replace?: boolean }) => {
      if (/^https?:\/\//i.test(to)) {
        window.open(to, "_blank", "noopener,noreferrer");
        return;
      }
      const targetUrl = new URL(withBasePath(to), window.location.origin);
      const currentFull =
        window.location.pathname + window.location.search + window.location.hash;
      const targetFull =
        targetUrl.pathname + targetUrl.search + targetUrl.hash;

      if (currentFull !== targetFull) {
        if (options?.replace) {
          window.history.replaceState(null, "", targetFull);
        } else {
          window.history.pushState(null, "", targetFull);
        }
      }

      const nextLoc = {
        pathname: stripBasePath(targetUrl.pathname),
        search: targetUrl.search,
        hash: targetUrl.hash,
      };
      setLoc(nextLoc);

      if (targetUrl.hash && !targetUrl.hash.startsWith("#code=")) {
        requestAnimationFrame(() => {
          const id = decodeURIComponent(targetUrl.hash.slice(1));
          const el = document.getElementById(id);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      } else {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    },
    [],
  );

  return (
    <RouterContext.Provider value={{ ...loc, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("useRouter must be used inside RouterProvider");
  return ctx;
}

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
  replace?: boolean;
}

export function Link({ to, replace, onClick, target, ...rest }: LinkProps) {
  const { navigate } = useRouter();
  const isExternal = /^https?:\/\//i.test(to) || target === "_blank";
  const href = isExternal ? to : withBasePath(to);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      isExternal ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    navigate(to, { replace });
  };

  return (
    <a
      href={href}
      onClick={handleClick}
      target={target}
      rel={isExternal ? "noopener noreferrer" : rest.rel}
      {...rest}
    />
  );
}
