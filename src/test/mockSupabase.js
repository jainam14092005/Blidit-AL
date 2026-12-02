export function createMockSupabase({ requireEmailVerification = false } = {}) {
  const state = {
    currentUser: null,
    currentSession: null,
    listeners: new Set(),
    oauthCalls: [],
    resetCalls: [],
    tables: {
      profiles: [],
      workspaces: [],
      workspace_members: [],
      workspace_invitations: [],
      user_preferences: [],
      conversations: [],
      messages: [],
      ai_settings: [],
    },
  };

  let seq = 1;
  const nextUuid = (prefix = '00000000-0000-4000-8000') =>
    `${prefix}-${String(seq++).padStart(12, '0')}`;

  function notifyAuth(event, session) {
    for (const cb of state.listeners) {
      cb(event, session);
    }
  }

  function createQueryBuilder(table) {
    const filters = [];
    let orderSpec = null;
    let limitCount = null;
    let pendingOp = 'select';
    let pendingPayload = null;
    let returnSingle = false;
    let returnMaybeSingle = false;

    function applyFilters(rows) {
      return rows.filter((row) =>
        filters.every((f) => {
          if (f.type === 'eq') return row[f.col] === f.val;
          if (f.type === 'is') return row[f.col] === f.val;
          if (f.type === 'in') return f.vals.includes(row[f.col]);
          return true;
        }),
      );
    }

    const builder = {
      select() {
        return builder;
      },
      insert(payload) {
        pendingOp = 'insert';
        pendingPayload = Array.isArray(payload) ? payload : [payload];
        return builder;
      },
      update(payload) {
        pendingOp = 'update';
        pendingPayload = payload;
        return builder;
      },
      delete() {
        pendingOp = 'delete';
        return builder;
      },
      eq(col, val) {
        filters.push({ type: 'eq', col, val });
        return builder;
      },
      is(col, val) {
        filters.push({ type: 'is', col, val });
        return builder;
      },
      in(col, vals) {
        filters.push({ type: 'in', col, vals });
        return builder;
      },
      order(col, { ascending = true } = {}) {
        orderSpec = { col, ascending };
        return builder;
      },
      limit(count) {
        limitCount = count;
        return builder;
      },
      single() {
        returnSingle = true;
        return builder;
      },
      maybeSingle() {
        returnMaybeSingle = true;
        return builder;
      },
      then(resolve, reject) {
        try {
          const tableRows = state.tables[table];
          let resultRows = [];

          if (pendingOp === 'select') {
            let baseRows = tableRows;
            if (table === 'workspaces' && state.currentUser) {
              const memberWsIds = new Set(
                state.tables.workspace_members
                  .filter((m) => m.user_id === state.currentUser.id)
                  .map((m) => m.workspace_id),
              );
              baseRows = tableRows.filter(
                (w) => memberWsIds.has(w.id) || w.owner_id === state.currentUser.id,
              );
            } else if (
              (table === 'conversations' || table === 'messages') &&
              state.currentUser
            ) {
              const memberWsIds = new Set(
                state.tables.workspace_members
                  .filter((m) => m.user_id === state.currentUser.id)
                  .map((m) => m.workspace_id),
              );
              baseRows = tableRows.filter(
                (row) =>
                  row.user_id === state.currentUser.id &&
                  memberWsIds.has(row.workspace_id),
              );
            }
            resultRows = [...applyFilters(baseRows)];
            if (orderSpec) {
              resultRows.sort((a, b) => {
                const av = a[orderSpec.col] ?? '';
                const bv = b[orderSpec.col] ?? '';
                return orderSpec.ascending
                  ? String(av).localeCompare(String(bv))
                  : String(bv).localeCompare(String(av));
              });
            }
            if (limitCount !== null) {
              resultRows = resultRows.slice(0, limitCount);
            }
          } else if (pendingOp === 'insert') {
            const inserted = pendingPayload.map((item) => ({
              id: item.id || nextUuid(),
              created_at: item.created_at || new Date().toISOString(),
              updated_at: item.updated_at || new Date().toISOString(),
              ...item,
            }));
            tableRows.push(...inserted);
            resultRows = inserted;
          } else if (pendingOp === 'update') {
            const matched = applyFilters(tableRows);
            for (const row of matched) {
              Object.assign(row, pendingPayload, {
                updated_at: new Date().toISOString(),
              });
            }
            resultRows = matched;
          } else if (pendingOp === 'delete') {
            const matched = new Set(applyFilters(tableRows));
            if (table === 'workspaces') {
              const actorMember = state.tables.workspace_members.find(
                (m) =>
                  Array.from(matched).some((w) => w.id === m.workspace_id) &&
                  m.user_id === state.currentUser?.id,
              );
              if (actorMember && actorMember.role !== 'owner') {
                return resolve({
                  data: null,
                  error: { message: 'new row violates row-level security policy' },
                });
              }
            }
            state.tables[table] = tableRows.filter((r) => !matched.has(r));
            resultRows = Array.from(matched);
          }

          if (returnSingle) {
            if (resultRows.length === 0) {
              return resolve({ data: null, error: { message: 'Row not found' } });
            }
            return resolve({ data: { ...resultRows[0] }, error: null });
          }

          if (returnMaybeSingle) {
            return resolve({
              data: resultRows[0] ? { ...resultRows[0] } : null,
              error: null,
            });
          }

          return resolve({
            data: resultRows.map((r) => ({ ...r })),
            error: null,
          });
        } catch (err) {
          return reject ? reject(err) : resolve({ data: null, error: err });
        }
      },
    };

    return builder;
  }

  return {
    state,
    auth: {
      async getSession() {
        return { data: { session: state.currentSession }, error: null };
      },
      onAuthStateChange(callback) {
        state.listeners.add(callback);
        return {
          data: {
            subscription: {
              unsubscribe: () => state.listeners.delete(callback),
            },
          },
        };
      },
      async signUp({ email, password, options }) {
        const cleanEmail = email.trim().toLowerCase();
        if (state.tables.profiles.some((p) => p.email === cleanEmail)) {
          return { data: null, error: { message: 'User already registered' } };
        }
        const userId = nextUuid('aaaaaaaa-aaaa-4aaa-8aaa');
        const user = {
          id: userId,
          email: cleanEmail,
          user_metadata: options?.data || {},
          password,
        };

        state.tables.profiles.push({
          id: userId,
          email: cleanEmail,
          full_name: options?.data?.full_name || 'Builder',
          phone: '',
          job_title: '',
          company_name: '',
          country: '',
          state: '',
          city: '',
          avatar_url: null,
          onboarding_completed: false,
        });

        state.tables.user_preferences.push({
          id: nextUuid(),
          user_id: userId,
          theme: 'dark',
          compact_sidebar: false,
          email_notifications: true,
          workspace_alerts: true,
          security_alerts: true,
          product_updates: false,
        });

        state.tables.ai_settings.push({
          id: nextUuid(),
          user_id: userId,
          workspace_id: null,
          default_model: 'gpt-4o-mini',
          system_prompt: '',
          temperature: 0.7,
          max_tokens: 2048,
          stream_responses: true,
        });

        if (requireEmailVerification) {
          return { data: { user, session: null }, error: null };
        }

        const session = { access_token: 'mock-jwt-token', user };
        state.currentUser = user;
        state.currentSession = session;
        notifyAuth('SIGNED_IN', session);
        return { data: { user, session }, error: null };
      },
      async signInWithPassword({ email }) {
        const cleanEmail = email.trim().toLowerCase();
        const existingProfile = state.tables.profiles.find((p) => p.email === cleanEmail);
        if (!existingProfile) {
          return { data: null, error: { message: 'Invalid login credentials' } };
        }
        const user = {
          id: existingProfile.id,
          email: cleanEmail,
          user_metadata: { full_name: existingProfile.full_name },
        };
        const session = { access_token: 'mock-jwt-token', user };
        state.currentUser = user;
        state.currentSession = session;
        notifyAuth('SIGNED_IN', session);
        return { data: { user, session }, error: null };
      },
      async signInWithOAuth({ provider, options }) {
        state.oauthCalls.push({ provider, options });
        return { data: { provider, url: 'https://accounts.google.com/o/oauth2/v2/auth' }, error: null };
      },
      async resetPasswordForEmail(email, options) {
        state.resetCalls.push({ email, options });
        return { data: {}, error: null };
      },
      async updateUser({ password }) {
        if (!state.currentUser) {
          return { data: null, error: { message: 'Auth session missing!' } };
        }
        state.currentUser.password = password;
        return { data: { user: state.currentUser }, error: null };
      },
      async signOut() {
        state.currentUser = null;
        state.currentSession = null;
        notifyAuth('SIGNED_OUT', null);
        return { error: null };
      },
    },
    storage: {
      from() {
        return {
          async upload(path) {
            return { data: { path }, error: null };
          },
          getPublicUrl(path) {
            return { data: { publicUrl: `https://mock-storage.supabase.co/${path}` } };
          },
        };
      },
    },
    from(table) {
      return createQueryBuilder(table);
    },
    async rpc(fnName, params) {
      const actorId = state.currentUser?.id;

      if (fnName === 'create_workspace_with_owner') {
        if (!actorId) return { data: null, error: { message: 'Authentication required' } };
        const wsId = nextUuid('cccccccc-cccc-4ccc-8ccc');
        const workspace = {
          id: wsId,
          name: params.p_name,
          slug: `${params.p_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${seq}`,
          description: params.p_description || '',
          industry: params.p_industry || '',
          company_size: params.p_company_size || '',
          country: params.p_country || '',
          state: params.p_state || '',
          city: params.p_city || '',
          logo_url: params.p_logo_url || null,
          owner_id: actorId,
          created_by: actorId,
          created_at: new Date().toISOString(),
        };
        state.tables.workspaces.push(workspace);
        state.tables.workspace_members.push({
          id: nextUuid(),
          workspace_id: wsId,
          user_id: actorId,
          role: 'owner',
        });
        return { data: workspace, error: null };
      }

      if (fnName === 'create_workspace_invitation') {
        const actorMember = state.tables.workspace_members.find(
          (m) => m.workspace_id === params.p_workspace_id && m.user_id === actorId,
        );
        if (!actorMember || !['owner', 'admin'].includes(actorMember.role)) {
          return { data: null, error: { message: 'Insufficient permissions to invite' } };
        }
        if (actorMember.role === 'admin' && params.p_role === 'admin') {
          return { data: null, error: { message: 'Only workspace owners can invite admins' } };
        }
        const token = `tok_${seq++}_secure`;
        const inv = {
          id: nextUuid('99999999-9999-4999-8999'),
          workspace_id: params.p_workspace_id,
          email: params.p_email.toLowerCase(),
          role: params.p_role || 'member',
          token_hash: token,
          invited_by: actorId,
          status: 'pending',
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          created_at: new Date().toISOString(),
        };
        state.tables.workspace_invitations.push(inv);
        return {
          data: { ...inv, invite_token: token },
          error: null,
        };
      }

      if (fnName === 'get_invitation_preview') {
        const inv = state.tables.workspace_invitations.find(
          (i) => i.token_hash === params.p_token,
        );
        if (!inv) return { data: null, error: { message: 'Invalid invitation token' } };
        const ws = state.tables.workspaces.find((w) => w.id === inv.workspace_id);
        return {
          data: {
            id: inv.id,
            workspace_id: inv.workspace_id,
            workspace_name: ws?.name || 'Workspace',
            workspace_industry: ws?.industry || '',
            role: inv.role,
            status: inv.status,
            expires_at: inv.expires_at,
            email_hint: inv.email.replace(/(^.).*(@.*$)/, '$1***$2'),
          },
          error: null,
        };
      }

      if (fnName === 'accept_workspace_invitation') {
        if (!actorId) return { data: null, error: { message: 'Authentication required' } };
        const inv = state.tables.workspace_invitations.find(
          (i) => i.token_hash === params.p_token,
        );
        if (!inv || inv.status !== 'pending') {
          return { data: null, error: { message: 'Invalid invitation' } };
        }
        if (inv.email.toLowerCase() !== state.currentUser.email.toLowerCase()) {
          return {
            data: null,
            error: { message: 'This invitation was issued to a different email address' },
          };
        }
        inv.status = 'accepted';
        state.tables.workspace_members.push({
          id: nextUuid(),
          workspace_id: inv.workspace_id,
          user_id: actorId,
          role: inv.role,
        });
        const ws = state.tables.workspaces.find((w) => w.id === inv.workspace_id);
        return { data: ws, error: null };
      }

      if (fnName === 'reject_workspace_invitation') {
        const inv = state.tables.workspace_invitations.find(
          (i) => i.token_hash === params.p_token,
        );
        if (!inv) return { data: null, error: { message: 'Invalid invitation' } };
        if (inv.email.toLowerCase() !== state.currentUser?.email?.toLowerCase()) {
          return {
            data: null,
            error: { message: 'This invitation was issued to a different email address' },
          };
        }
        inv.status = 'rejected';
        return { data: true, error: null };
      }

      if (fnName === 'revoke_workspace_invitation') {
        const inv = state.tables.workspace_invitations.find(
          (i) => i.id === params.p_invitation_id,
        );
        if (!inv) return { data: null, error: { message: 'Invitation not found' } };
        inv.status = 'revoked';
        return { data: true, error: null };
      }

      if (fnName === 'update_workspace_member_role') {
        if (params.p_target_user_id === actorId) {
          return { data: null, error: { message: 'You cannot change your own workspace role' } };
        }
        const actorMember = state.tables.workspace_members.find(
          (m) => m.workspace_id === params.p_workspace_id && m.user_id === actorId,
        );
        const targetMember = state.tables.workspace_members.find(
          (m) => m.workspace_id === params.p_workspace_id && m.user_id === params.p_target_user_id,
        );
        if (!actorMember || !['owner', 'admin'].includes(actorMember.role)) {
          return { data: null, error: { message: 'Insufficient permissions' } };
        }
        if (!targetMember || targetMember.role === 'owner') {
          return { data: null, error: { message: 'Owner role cannot be reassigned here' } };
        }
        if (actorMember.role === 'admin' && targetMember.role === 'admin') {
          return { data: null, error: { message: 'Admins cannot change another admin role' } };
        }
        targetMember.role = params.p_new_role;
        return { data: targetMember, error: null };
      }

      if (fnName === 'remove_workspace_member') {
        const targetMember = state.tables.workspace_members.find(
          (m) => m.workspace_id === params.p_workspace_id && m.user_id === params.p_target_user_id,
        );
        if (!targetMember || targetMember.role === 'owner') {
          return { data: null, error: { message: 'Workspace owner cannot be removed' } };
        }
        state.tables.workspace_members = state.tables.workspace_members.filter(
          (m) => m.id !== targetMember.id,
        );
        return { data: true, error: null };
      }

      return { data: null, error: { message: `Unknown RPC: ${fnName}` } };
    },
  };
}
