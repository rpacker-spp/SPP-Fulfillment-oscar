import { useEffect } from "react";

export function useTitle(title: string) {
  useEffect(() => {
    document.title = `O.S.C.A.R SPP - ${title}`;
    
    // Cleanup: restore default title when component unmounts
    return () => {
      document.title = "O.S.C.A.R SPP - Order Fulfillment Management";
    };
  }, [title]);
}