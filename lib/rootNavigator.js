const PUBLIC_ROUTES = [

  "/welcome",

  "/login",

  "/forgot-password",

  "/reset-password",

  "/personal",

  "/personal/join",

  "/referral",
  "/start",
  "/introducer-agreement/accept",
  "/capacity-check",

  "/organisation/join",
  "/organisation/hr-join",
  "/organisation/register",

  "/organisation-learning",

  "/organisations",

"/workplace-applications",

"/workplace-setup",

];



export const personalSteps = ["orientation", "assessment", "body", "coach", "journal", "insights"];

export function guidedStep(identity) {
  const personal = identity?.personal;
  if (!identity?.capabilities?.canUsePersonal || personal?.orientationCompleted ||
      (!personal?.hasProfile && !personal?.subscription)) return null;
  return personalSteps.includes(personal?.orientationStep) ? personal.orientationStep : "orientation";
}



const PERSONAL_ROUTES = [

  "/",

  "/orientation",

  "/coach",

  "/assessment",

  "/check-in",

  "/onboarding-complete",
  "/playbook",

  "/journal",

  "/body",

  "/mind",

  "/insights",

  "/profile",

];



const WORKPLACE_ROUTES = [

  "/hr-coach", "/executive-review", "/intervention-review", "/presentation-support",
  "/explore-approaches", "/launch-kit", "/special-interest-presentations",
  "/business-performance", "/org-insights",

  "/organisation-structure",

];



function matchesRoute(pathname, routes) {

  return routes.some((route) => {

    if (route === "/") {

      return pathname === "/";

    }



    return (

      pathname === route ||

      pathname.startsWith(`${route}/`)

    );

  });

}



export function isWorkplacePage(pathname) {
  return matchesRoute(pathname, WORKPLACE_ROUTES) || pathname === "/organisation-learning";
}

export function getRootDestination(

  identity,

  pathname = "/"

) {

  // Exact match only. No other Personal pages or nested paths are public.
  if (pathname === "/safety") return null;

  // Public pages remain available without authentication.

  if (matchesRoute(pathname, PUBLIC_ROUTES)) {

    return null;

  }



  // Nobody is signed in.

  if (!identity) {

    return "/welcome";

  }



  const canUseWorkplace =

    identity.capabilities?.canUseWorkplace === true &&
    Boolean(identity.workplace?.activeOrganisation?.covered);



  const canUsePersonal =

    identity.capabilities?.canUsePersonal === true;



  const activeExperience =

    identity.activeExperience || "personal";



  /*

   * WORKPLACE ACCESS MUST BE CHECKED BEFORE

   * PERSONAL PROFILE AND ORIENTATION.

   *

   * An HR user may use Workplace without first

   * creating a personal Root profile.

   */

  if (matchesRoute(pathname, WORKPLACE_ROUTES)) {

    if (!canUseWorkplace) {

      return "/";

    }



    return null;

  }



  // Only genuine Workplace users may use the selector.

  if (pathname === "/choose-experience") {

    return canUseWorkplace ? null : "/";

  }



  /*

   * Everything below this point relates to

   * the Personal Root experience.

   */



  if (matchesRoute(pathname, PERSONAL_ROUTES)) {

    if (!canUsePersonal) {

      if (identity.workplace?.billingMemberships?.length || identity.organisationContext?.activeMembership?.billing) {
        return "/organisations/billing";
      }
      return identity.organisations?.length ? "/personal/join?coverage=ended" : "/personal/join";

    }

    const step = guidedStep(identity);
    if (step) {
      if (step === "assessment" && pathname === "/check-in") return null;
      return pathname === "/" + step ? null : "/" + step;
    }
    if (!identity.personal?.hasProfile) return "/welcome";

    // HR users currently operating in Workplace

    // are returned to their Workplace dashboard.

    if (

      canUseWorkplace &&

      activeExperience === "workplace"

    ) {

      return "/org-insights";

    }



    return null;

  }



  // Leave unknown routes to Next.js and its 404 handling.

  return null;

}
