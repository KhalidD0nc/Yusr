import { PLANS } from "@/lib/catalog";
import { DemoAside } from "./components/DemoAside";
import { DemoProvider } from "./components/DemoProvider";
import { OpenYusrButton, PlanGrid } from "./components/PlanGrid";
import { YusrWidget } from "./components/YusrWidget";

/** Plans page ported from ui/index.html (the visual spec), with the real catalog and a working Yusr. */
export default function Home() {
  return (
    <DemoProvider>
      <header className="site-header">
        <div className="nav-shell">
          <a className="brand" href="#" aria-label="Soob home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/soob-logo.png" alt="Soob logo" />
          </a>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#">Home</a>
            <a className="active" href="#plans">
              Umrah eSIM
            </a>
          </nav>
          <div className="nav-actions">
            <OpenYusrButton className="join-button">Talk to Yusr ✦</OpenYusrButton>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="plans">
          <div className="hero-glow glow-one" />
          <div className="hero-glow glow-two" />
          <div className="hero-content">
            <h1>
              Umrah eSIM plans,
              <br />
              with help in your language
            </h1>
            <p>
              Three 7-day eSIM plans for Umrah and Hajj visitors. Lost your QR code, can’t scan it, or need more data?
              Ask Yusr by voice in Bahasa Indonesia, العربية, English, Türkçe or 中文.
            </p>
          </div>
        </section>

        <section className="plans-area">
          <div className="content-shell">
            <DemoAside />
            <div className="results">
              <div className="results-toolbar">
                <div>
                  <h2>Plans for your trip</h2>
                  <span>
                    {PLANS.length} plans · 7 days · prices include VAT
                  </span>
                </div>
              </div>
              <PlanGrid plans={PLANS} />
            </div>
          </div>
        </section>

        <section className="help-section">
          <div>
            <span>Need help with your eSIM?</span>
            <strong>Yusr already knows your order. Just say what you need, in any of five languages.</strong>
          </div>
          <OpenYusrButton>Talk to Yusr ✦</OpenYusrButton>
        </section>

        <section className="faq-section">
          <div className="faq-copy">
            <span>Before you travel</span>
            <h2>eSIM questions, answered</h2>
            <p>Short answers about installing and using your Umrah eSIM.</p>
          </div>
          <div className="faq-list">
            <details open>
              <summary>
                How do I install my eSIM? <span>＋</span>
              </summary>
              <p>Scan the QR code from your email. If the camera can’t read it, Yusr shows the details to enter manually.</p>
            </details>
            <details>
              <summary>
                I lost my QR code. What now? <span>＋</span>
              </summary>
              <p>Ask Yusr to send it again. It goes to the email on your order, once your identity check is complete.</p>
            </details>
            <details>
              <summary>
                Can I get more data during my trip? <span>＋</span>
              </summary>
              <p>Yes. You pay the price difference and keep the same expiry date. Nothing changes until you confirm.</p>
            </details>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <div className="footer-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/soob-logo.png" alt="Soob logo" />
            <p>Find your perfect plan in seconds.</p>
          </div>
          <div>
            <h3>Quick links</h3>
            <a href="#plans">Umrah eSIM plans</a>
            <a href="#">Support</a>
          </div>
          <div>
            <h3>Languages Yusr speaks</h3>
            <span className="footer-langs">Bahasa Indonesia · العربية · English · Türkçe · 中文</span>
          </div>
        </div>
        <div className="footer-bottom">
          <span>Built for Telethon 2026 · Track 02, customer service</span>
          <span>Demo: plans from Telotim dummy data. Orders, emails, lines and upgrades are simulated.</span>
        </div>
      </footer>

      <YusrWidget />
    </DemoProvider>
  );
}
