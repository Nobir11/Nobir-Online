> SEPTEMBER 8 UPDATE: Follow START-HERE-BN.md first. Older deployment / SQL instructions below are retained for historical reference. Public now needs Netlify Functions deployment.

# Deployment checklist

Follow DEPLOYMENT-GUIDE-BN.md.

- Back up the existing deploys, database and uploaded files.
- Run the precheck and both additive updates in the existing project.
- Deploy Public and Admin separately. Use Git/Netlify CLI for the bundled Public function.
- Deploy admin-invite; configure origins, redirects and SMTP.
- Test invitation, account photo, course cover, enrollment/progress, publish/delete/export, contact, landing ZIP and mobile alignment.
- Keep the prior deploy for rollback.
