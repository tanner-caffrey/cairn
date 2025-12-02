import Link from "next/link";
import { notFound } from "next/navigation";
import { AtpAgent } from "@atproto/api";
import { CairnAgent } from "@cairn-garden/sdk";
import { InteractionForm } from "./interaction-form";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
}

async function getCairn(handle: string, cairnName: string) {
  const agent = new AtpAgent({ service: "https://bsky.social" });
  const cairnAgent = new CairnAgent({ agent });

  try {
    const cairn = await cairnAgent.getCairn(handle, cairnName);
    return cairn;
  } catch (error) {
    console.error("Failed to fetch cairn:", error);
    return null;
  }
}

export default async function CairnPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  const cairn = await getCairn(decodedHandle, decodedCairnName);

  if (!cairn) {
    notFound();
  }

  const { value } = cairn;

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        <header>
          <Link href="/" className="text-sm text-gray-500 hover:text-gray-700">
            &larr; Back
          </Link>
        </header>

        <article className="space-y-6">
          <div className="space-y-2">
            <span className="text-sm text-gray-500 uppercase tracking-wide">
              {value.type}
            </span>
            <h1 className="text-4xl font-light">{value.title}</h1>
            <p className="text-gray-600">by @{decodedHandle}</p>
          </div>

          {value.description && (
            <p className="text-lg text-gray-700 leading-relaxed">
              {value.description}
            </p>
          )}

          {value.blessing?.enabled && (
            <div className="p-6 bg-amber-50 rounded-lg border border-amber-200">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{value.blessing.symbol || "✨"}</span>
                <div>
                  <p className="font-medium">Blessing available</p>
                  <p className="text-sm text-gray-600">
                    Interact with this cairn to receive: {value.blessing.text}
                  </p>
                </div>
              </div>
            </div>
          )}
        </article>

        <section className="space-y-4">
          <h2 className="text-xl font-medium">Leave your mark</h2>
          <InteractionForm
            cairnUri={cairn.uri}
            cairnType={value.type}
            blessing={value.blessing}
          />
        </section>
      </div>
    </main>
  );
}
