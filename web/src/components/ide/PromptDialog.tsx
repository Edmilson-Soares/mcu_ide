// Diálogo de texto (shadcn Dialog) usado como `await askText(...)`.
import { Button } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface Request {
  title: string;
  description?: string;
  value: string;
  placeholder?: string;
  ok?: string;
  resolve: (v: string | null) => void;
}

let push: ((r: Request) => void) | null = null;

export function askText(title: string, opts: Partial<Omit<Request, "title" | "resolve">> = {}): Promise<string | null> {
  return new Promise((resolve) => {
    if (!push) return resolve(window.prompt(title, opts.value ?? ""));
    push({ title, value: opts.value ?? "", description: opts.description, placeholder: opts.placeholder, ok: opts.ok, resolve });
  });
}

export function PromptDialogHost() {
  const [req, setReq] = useState<Request | null>(null);
  const [value, setValue] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    push = (r) => {
      setReq(r);
      setValue(r.value);
    };
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (req) setTimeout(() => {
      input.current?.focus();
      const dot = req.value.lastIndexOf(".");
      input.current?.setSelectionRange(0, dot > 0 ? dot : req.value.length);
    }, 30);
  }, [req]);

  const finish = (v: string | null) => {
    req?.resolve(v);
    setReq(null);
  };

  return (
    <Dialog open={req !== null} onOpenChange={(o) => !o && finish(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{req?.title}</DialogTitle>
          {req?.description && <DialogDescription>{req.description}</DialogDescription>}
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) finish(value.trim());
          }}
        >
          <Input ref={input} value={value} placeholder={req?.placeholder} onChange={(e) => setValue(e.target.value)} />
          <DialogFooter className="mt-4">
            <Button variant="ghost" size="sm" onPress={() => finish(null)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" type="submit" isDisabled={!value.trim()}>
              {req?.ok ?? "OK"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
