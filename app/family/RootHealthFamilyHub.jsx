"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RootEnso from "../../components/RootEnso";
import { supabase } from "../../lib/supabase";
import {
  FAMILY_NAV_ITEMS,
  OPPORTUNITY_EXAMPLES,
  PRACTICE_GUIDES,
  PROFESSIONAL_LEARNING_TOPICS,
} from "./content";
import "./family.css";

function Panel({ children, className = "" }) {
  return <section className={`family-panel ${className}`.trim()}>{children}</section>;
}

function AccessNotice({ error }) {
  return (
    <main className="family-gate">
      <section className="family-gate-card" role="status">
        <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
        <p className="family-eyebrow">Root Health Family</p>
        <h1>{error ? "Access could not be verified" : "Checking your private access"}</h1>
        <p>{error || "Please wait while Root confirms your invited professional account."}</p>
        {error && <Link className="family-button" href="/introducer">Return to Root Health</Link>}
      </section>
    </main>
  );
}

function HomeContent({ member }) {
  const firstName = String(member.displayName || "").trim().split(/\s+/)[0];
  const greetingName = firstName && !firstName.includes("@") ? firstName : "there";

  return (
    <>
      <section className="family-hero family-hero-home family-panel">
        <div className="family-hero-copy">
          <p className="family-eyebrow">Your professional space</p>
          <h1 className="family-home-greeting">Welcome back, {greetingName}.</h1>
          <p>Discover opportunities to support your clients and grow your consultancy.</p>
          <div className="family-actions">
            <Link className="family-button" href="/family/opportunities">Explore opportunities</Link>
            <Link className="family-button family-button-secondary" href="/family/professional-learning">Professional learning</Link>
          </div>
        </div>
        <div className="family-status-card">
          <span className="family-status-dot" aria-hidden="true" />
          <span className="family-status-caption">Your verified status</span>
          <strong>{member.statusLabel}</strong>
          <span>Fictional demonstration access is active.</span>
        </div>
      </section>

      <section className="family-client-intelligence family-panel" aria-labelledby="family-client-intelligence-title">
        <div className="family-intelligence-heading">
          <div>
            <p className="family-eyebrow">Client intelligence · future-state preview</p>
            <h2 id="family-client-intelligence-title">A clearer view of where to help next</h2>
            <p>This future briefing is designed to connect authorised client signals with thoughtful, practical consultancy support.</p>
          </div>
          <span className="family-illustrative-badge">Illustrative only</span>
        </div>
        <p className="family-illustrative-notice">No employer accounts, live engagement measures, or client relationships are connected in Phase 1. Every example below is fictional.</p>
        <div className="family-intelligence-metrics">
          <div><span>Authorised employer clients</span><strong>3</strong><small>illustrative</small></div>
          <div><span>Engaging well</span><strong>2</strong><small>illustrative</small></div>
          <div><span>May need attention</span><strong>1</strong><small>illustrative</small></div>
        </div>
        <div className="family-intelligence-next">
          <div>
            <span className="family-field-label">Most significant illustrative opportunity</span>
            <h3>Check whether launch support reaches shift and remote teams</h3>
            <p>A fictional aggregate pattern could prompt a conversation about communication access. It cannot explain why any individual has or has not engaged.</p>
          </div>
          <div>
            <span className="family-field-label">Suggested next action</span>
            <p>Ask the authorised employer contact which communication channels and protected time are available, then agree a proportionate follow-up.</p>
            <Link className="family-inline-link" href="/family/opportunities">Explore the fictional examples <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </section>
    </>
  );
}

function ExploreRootContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Explore Root</p>
        <h1>See how Root supports a workplace.</h1>
        <p>Use the existing fictional Root Health demonstration to explore workplace insights and intervention planning. The example organisation and workforce information are fictional.</p>
      </header>
      <div className="family-grid family-grid-two">
        <Panel className="family-feature-panel">
          <span className="family-card-icon" aria-hidden="true">✦</span>
          <p className="family-eyebrow">Fictional intervention showcase</p>
          <h2>Explore intervention examples</h2>
          <p>See how a fictional workplace concern can lead to a targeted learning proposal.</p>
          <Link className="family-button" href="/demo/interventions">Open the fictional showcase</Link>
        </Panel>
        <Panel className="family-feature-panel">
          <span className="family-card-icon" aria-hidden="true">◎</span>
          <p className="family-eyebrow">Existing Root demonstration</p>
          <h2>Continue into the fictional workplace</h2>
          <p>Open the current demonstration experience and its clearly labelled fictional employer information.</p>
          <Link className="family-button" href="/choose-experience">Open Root demonstration</Link>
        </Panel>
      </div>
      <p className="family-footnote">The Hub does not change the existing demonstration, submit a live referral, send an employer request, or connect to real employer data.</p>
    </>
  );
}

function LearningResourcesContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Learning & Resources</p>
        <h1>Practical guidance for thoughtful consultancy.</h1>
        <p>Use these reusable prompts to help employers plan engagement, access, implementation, and review. Adapt them to the client’s context and permission.</p>
      </header>
      <div className="family-guide-list">
        {PRACTICE_GUIDES.map((guide, index) => (
          <Panel className="family-guide" key={guide.title}>
            <div className="family-guide-index">0{index + 1}</div>
            <div>
              <h2>{guide.title}</h2>
              <p>{guide.purpose}</p>
              <ol>{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            </div>
          </Panel>
        ))}
      </div>
      <div className="family-callout">
        <strong>Use evidence carefully</strong>
        <span>Keep delivery records separate from wellbeing outcomes. A change over time does not, on its own, show what caused the change.</span>
      </div>
    </>
  );
}

function OpportunitiesContent() {
  return (
    <>
      <header className="family-page-heading family-page-heading-opportunities">
        <p className="family-eyebrow">My Opportunities · fictional practice examples</p>
        <h1>Turn workplace signals into useful next steps.</h1>
        <p>These examples help you shape a client conversation and possible consultancy support. Each explains what is observed, what remains unknown, and how to review a proportionate action.</p>
      </header>
      <div className="family-callout family-callout-demo">
        <span className="family-demo-mark">FICTIONAL</span>
        <span>All six scenarios below are demonstration material. They are not live client data, measured results, or evidence of demand for a paid service.</span>
      </div>
      <div className="family-opportunity-list">
        {OPPORTUNITY_EXAMPLES.map((item, index) => (
          <article className="family-opportunity family-panel" key={item.id}>
            <div className="family-opportunity-top">
              <span className="family-opportunity-index">0{index + 1}</span>
              <span className="family-fiction-label">Fictional example</span>
            </div>
            <h2>{item.title}</h2>
            <div className="family-consultancy family-opportunity-service">
              <div>
                <span className="family-field-label">Suggested professional service</span>
                <p>{item.service}</p>
              </div>
              <div className="family-opportunity-rationale">
                <span className="family-field-label">Why Root identified this opportunity</span>
                <p>{item.why}</p>
              </div>
            </div>
            <div className="family-opportunity-evidence">
              <div>
                <span className="family-field-label">Illustrative client signal</span>
                <p>{item.signal}</p>
              </div>
              <div className="family-unknown">
                <span className="family-field-label">Evidence limits and what remains unknown</span>
                <p>{item.unknown}</p>
              </div>
            </div>
            <details className="family-details">
              <summary>Explore suggested actions</summary>
              <div className="family-detail-grid">
                <div>
                  <h3>Questions to discuss with HR</h3>
                  <ul>{item.questions.map((question) => <li key={question}>{question}</li>)}</ul>
                </div>
                <div>
                  <h3>Practical steps</h3>
                  <ol>{item.steps.map((step) => <li key={step}>{step}</li>)}</ol>
                </div>
              </div>
              <div className="family-followup">
                <span className="family-field-label">Suggested follow-up</span>
                <p>{item.followup}</p>
              </div>
              <div className="family-followup family-improvement-indicator">
                <span className="family-field-label">What might indicate improvement</span>
                <p>{item.improvement}</p>
              </div>
            </details>
          </article>
        ))}
      </div>
    </>
  );
}

function ReferralsContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">My Referrals</p>
        <h1>Keep your referral attribution clear.</h1>
        <p>Root’s existing referral links identify an introducer when an eligible employer applies. The Hub does not create, change, or expose a referral code unless an approved consultant-safe API is available.</p>
      </header>
      <Panel className="family-referral-status">
        <span className="family-card-icon" aria-hidden="true">↗</span>
        <div>
          <span className="family-field-label">Live referral records</span>
          <h2>Not connected in Phase 1</h2>
          <p>No referral counts, employer names, commission records, or attribution data are displayed here. Your existing Root-issued referral arrangements remain unchanged.</p>
        </div>
      </Panel>
      <div className="family-grid family-grid-two">
        <Panel>
          <h2>How attribution works</h2>
          <p>Use only the referral link or campaign information supplied through Root’s existing approved process. A referral identifier records attribution; it does not grant access to an employer’s information.</p>
        </Panel>
        <Panel>
          <h2>Need your current link?</h2>
          <p>Ask Root through your existing contact route. This Hub will not guess a code or generate an unverified referral record.</p>
        </Panel>
      </div>
    </>
  );
}

function AccountContent({ member }) {
  const expires = member.expiresAt ? new Date(member.expiresAt) : null;
  const expiresLabel = expires && Number.isFinite(expires.getTime())
    ? expires.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "Not available";
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">My Agreement & Account</p>
        <h1>Your verified account details.</h1>
        <p>This page displays only information confirmed for your signed-in account. Agreement administration and commercial records remain in Root’s existing restricted workflow.</p>
      </header>
      <Panel className="family-account-card">
        <div className="family-account-avatar" aria-hidden="true">{member.displayName?.slice(0, 1)?.toUpperCase() || "R"}</div>
        <div className="family-account-details">
          <span className="family-field-label">Root-confirmed display name</span>
          <h2>{member.displayName}</h2>
          <span className="family-field-label">Verified email</span>
          <p>{member.email}</p>
          <span className="family-field-label">Current Hub status</span>
          <p>{member.statusLabel}</p>
          <span className="family-field-label">Fictional demonstration grant expiry</span>
          <p>{expiresLabel}</p>
        </div>
      </Panel>
      <div className="family-grid family-grid-two">
        <Panel>
          <h2>Account security</h2>
          <p>Use the existing Root account controls to manage your password. The Hub does not create a second account.</p>
          <Link className="family-inline-link" href="/introducer/change-password">Open account password settings <span aria-hidden="true">→</span></Link>
        </Panel>
        <Panel>
          <h2>Agreement documents</h2>
          <p>Agreement creation, acceptance, and commercial administration stay with Root’s existing restricted workflow. This page does not edit or issue agreements.</p>
        </Panel>
      </div>
    </>
  );
}

function ProfessionalLearningContent() {
  return (
    <>
      <header className="family-page-heading">
        <p className="family-eyebrow">Professional Learning</p>
        <h1>Develop the practice around your work.</h1>
        <p>Root plans to support professional questions, useful guidance, learning interests, and potential paid development for consultants.</p>
      </header>
      <div className="family-callout family-callout-soft">
        <strong>Designed for consultants</strong>
        <span>Future learning offers are intended for the professional community—not for employer employees. No interest or demand is being measured in this Phase 1 area.</span>
      </div>
      <div className="family-learning-grid">
        {PROFESSIONAL_LEARNING_TOPICS.map((topic, index) => (
          <Panel className="family-learning-card" key={topic.title}>
            <span className="family-topic-number">0{index + 1}</span>
            <h2>{topic.title}</h2>
            <p>{topic.copy}</p>
          </Panel>
        ))}
      </div>
      <section className="family-learning-promise">
        <span className="family-card-icon" aria-hidden="true">✧</span>
        <div>
          <h2>Help shape future professional development</h2>
          <p>In future, consultants may be able to ask professional questions, request extra guidance, share training interests, and indicate interest in paid webinars. Root would use voluntary, appropriately aggregated interests to identify useful development opportunities. Phase 1 collects, stores, and sends no responses; webinar demand has not been measured.</p>
        </div>
        <span className="family-coming-soon">Future option · not collecting</span>
      </section>
    </>
  );
}

const SECTION_CONTENT = {
  home: HomeContent,
  "explore-root": ExploreRootContent,
  "learning-resources": LearningResourcesContent,
  opportunities: OpportunitiesContent,
  referrals: ReferralsContent,
  "agreement-account": AccountContent,
  "professional-learning": ProfessionalLearningContent,
};

export default function RootHealthFamilyHub({ section }) {
  const router = useRouter();
  const [access, setAccess] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const ActiveContent = SECTION_CONTENT[section];
  const currentItem = FAMILY_NAV_ITEMS.find((item) => item.slug === section);

  useEffect(() => {
    let active = true;
    async function verify() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data?.session?.access_token) {
          router.replace(`/login?next=${encodeURIComponent(`/family/${section}`)}`);
          return;
        }
        const response = await fetch("/api/family/session", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${data.session.access_token}` },
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401) {
            router.replace(`/login?next=${encodeURIComponent(`/family/${section}`)}`);
            return;
          }
          throw new Error(result.error || "Your Root Health Family access could not be verified.");
        }
        if (active) setAccess(result);
      } catch (error) {
        if (active) setLoadError(error?.message || "The Hub is temporarily unavailable.");
      }
    }
    verify();
    return () => { active = false; };
  }, [router, section]);

  if (loadError) return <AccessNotice error={loadError} />;
  if (!access) return <AccessNotice />;

  const member = { ...access.member, email: access.member?.verifiedEmail };
  return (
    <main className="family-app">
      <div className="family-shell">
        <aside className="family-sidebar" aria-label="Root Health Family navigation">
          <Link className="family-brand" href="/family/home" aria-label="Root Health Family home">
            <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
            <span><strong>Root Health</strong><small>Family</small></span>
          </Link>
          <p className="family-nav-caption">YOUR PROFESSIONAL SPACE</p>
          <nav className="family-nav">
            {FAMILY_NAV_ITEMS.map((item) => (
              <Link key={item.slug} className={item.slug === section ? "family-nav-link is-active" : "family-nav-link"} aria-current={item.slug === section ? "page" : undefined} href={item.href}>
                <span className="family-nav-dot" aria-hidden="true" />{item.label}
              </Link>
            ))}
          </nav>
          <div className="family-sidebar-footer">
            <span className="family-status-dot" aria-hidden="true" />
            <span>{member.statusLabel}<small>Verified for this session</small></span>
          </div>
        </aside>
        <section className="family-main">
          <header className="family-mobile-header">
            <Link className="family-brand" href="/family/home">
              <span className="family-brand-mark" aria-hidden="true"><RootEnso size={34} /></span>
              <span><strong>Root Health</strong><small>Family</small></span>
            </Link>
            <details className="family-mobile-menu" open={menuOpen} onToggle={(event) => setMenuOpen(event.currentTarget.open)}>
              <summary aria-label="Open Root Health Family menu">Menu <span aria-hidden="true">☰</span></summary>
              <nav aria-label="Root Health Family mobile navigation">
                {FAMILY_NAV_ITEMS.map((item) => (
                  <Link key={item.slug} aria-current={item.slug === section ? "page" : undefined} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</Link>
                ))}
              </nav>
            </details>
          </header>
          <div className="family-topbar">
            <div><span className="family-breadcrumb">Root Health Family</span><span className="family-breadcrumb-separator" aria-hidden="true">/</span><span className="family-breadcrumb-current">{currentItem?.label}</span></div>
            <div className="family-profile">
              <span className="family-profile-avatar" aria-hidden="true">{member.displayName?.slice(0, 1)?.toUpperCase() || "R"}</span>
              <span>{member.displayName}<small>{member.status}</small></span>
            </div>
          </div>
          <div className="family-content">
            {section === "home" ? <HomeContent member={member} /> : section === "agreement-account" ? <AccountContent member={member} /> : ActiveContent ? <ActiveContent member={member} /> : null}
          </div>
          <footer className="family-footer"><span>Root Health Family</span><span>Professional workspace · fictional examples are labelled</span></footer>
        </section>
      </div>
    </main>
  );
}
