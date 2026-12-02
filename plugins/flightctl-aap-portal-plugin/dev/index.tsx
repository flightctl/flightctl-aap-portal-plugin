import '@backstage/cli/asset-types';
import { createDevApp } from '@backstage/frontend-dev-utils';

import plugin from '../src';
import { createAapAuthApiModule } from '@ansible/aap-app-auth/api-module';
import { createAapSignInModule } from '@ansible/aap-app-auth/sign-in';

createDevApp({
  features: [createAapAuthApiModule(), createAapSignInModule(), plugin],
});
