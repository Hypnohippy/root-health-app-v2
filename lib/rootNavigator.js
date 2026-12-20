const PUBLIC_ROUTES = [

  "/demo/interventions",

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



const ONBOARDING_ROUTES = [

  "/orientation",

  "/assessment",

  "/check-in",

];



const PERSONAL_ROUTES = [

  "/",

  "/orientation",

  "/coach",

  "/assessment",

  "/check-in",

  "/playbook",

  "/journal",

  "/body",

  "/mind",

  "/insights",

  "/profile",

];



const WORKPLACE_ROUTES = [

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



export function getRootDestination(

  identity,

  pathname = "/"

) {

  // This is an authenticated launch gateway, not a public content page.
  // Invitees may use login/reset-password; private experience selection
  // requires a current identity and server-verified Introducer grant.
  if (pathname === "/introducer") {
    if (!identity) return "/login?next=%2Fintroducer";
    return identity.introducerDemo?.enabled === true ? "/choose-experience" : "/";
  }

  if (identity?.introducerDemo?.enabled) {
    const permittedWorkplaceRoutes = ["/business-performance", "/org-insights", "/executive-review", "/launch-kit"];
    const restrictedWorkplaceRoutes = ["/hr-coach", "/organisations/pricing"];
    // The genuine live Presentation Support screen is safe for introducers
    // only when attached to their verified fictional employer grant.
    // Submission is separately disabled/previewed in the page workflow.
    if (matchesRoute(pathname, ["/presentation-support"])) {
      return identity.introducerDemo.employerAdminAvailable === true &&
        identity.capabilities?.canUseWorkplace === true &&
        identity.workplace?.activeOrganisation?.organisation_id === identity.introducerDemo.organisationId
        ? null : "/org-insights";
    }
    // The full live Organisation Learning page is now wired to the isolated,
    // grant-authorised fictional review service. It must not be sent back to
    // Dashboard; an unverified demo user still cannot enter this page.
    if (matchesRoute(pathname, ["/organisation-learning"])) {
      return identity.introducerDemo.employerAdminAvailable === true &&
        identity.capabilities?.canUseWorkplace === true &&
        identity.workplace?.activeOrganisation?.organisation_id === identity.introducerDemo.organisationId
        ? null : "/org-insights";
    }
    if (matchesRoute(pathname, ["/organisation-structure"]) && identity.introducerDemo.employerAdminAvailable !== true) return "/org-insights";
    if (matchesRoute(pathname, restrictedWorkplaceRoutes)) return "/org-insights";
    if (matchesRoute(pathname, permittedWorkplaceRoutes) && !identity.capabilities?.canUseWorkplace) return "/";
  }

  // Public pages remain available without authentication.

  if (matchesRoute(pathname, PUBLIC_ROUTES)) {

    return null;

  }



  // Nobody is signed in.

  if (!identity) {

    return "/welcome";

  }



  const canUseWorkplace =

    identity.capabilities?.canUseWorkplace === true;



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

      return "/personal/join";

    }

    // A newly paid Personal subscriber may not have a profile yet.
    // Let onboarding create it; organisation-only users keep their
    // existing profile/setup routing.

    if (!identity.personal?.hasProfile) {

      if (identity.personal?.subscription) {

        return matchesRoute(pathname, ONBOARDING_ROUTES)
          ? null
          : "/orientation";

      }

      return "/welcome";

    }



    // Orientation must be completed before using Root Personal.

    // Orientation and assessment remain available during onboarding.

    if (!identity.personal?.orientationCompleted) {

      if (matchesRoute(pathname, ONBOARDING_ROUTES)) {

        return null;

      }



      return "/orientation";

    }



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
