# Panamby CRM V39 — 8 melhorias por etapas

**Atenção:** esta branch de desenvolvimento não altera o site em produção até aprovação e mesclagem. Não publique sem testes e backup.

## Etapa 0 — preservar o que existe
1. Administrador: Excel / Backup → Fazer backup (exportação do aplicativo).
2. Fazer backup COMPLETO e restaurável do PostgreSQL, incluindo esquema, dados, funções e políticas RLS; testar uma restauração em outro projeto. O backup do CRM não substitui o PostgreSQL.
3. Registrar a contagem: SELECT kind, COUNT(*) FROM public.crm_records GROUP BY kind ORDER BY kind;
4. Salvar commit estável da main e conferir os perfis Administrador/Vendedor.
5. Não copiar dados pessoais reais, senhas nem chaves secretas para um repositório público; usar dados fictícios ou mascarados em homologação.

## Etapa 1 — interface e usabilidade (sem mudanças no banco)
Recursos 1, 2 e 3: menu retrátil, preferências locais (tema, marca d’água, espaçamento) e pesquisa global. O painel Cliente 360° é apenas de leitura. Testar preferencialmente em branch/repositório e Supabase de homologação.

## Etapa 2 — acompanhamento comercial (sem mudanças no banco)
Recursos 4, 6 e 7: central de avisos enquanto o site estiver aberto, ficha Cliente 360° e comparativos mensais por representante. Não cria nem altera registros.

## Etapa 3 — conexão e salvamento (sem mudanças no banco)
Recurso 8: indicador do último status de sincronização, informações de alterações pendentes e botão que aciona a atualização já existente. Não afirmar salvo sem confirmação.

## Etapa 4 — histórico auditável (migração SQL separada!)
Recurso 5:
1. No projeto de TESTE e após backup, executar supabase/01_auditoria_v39.sql.
2. Conferir crm_audit_log e testar RLS; somente Administradores podem consultar.
3. Criar, alterar e excluir um registro fictício. Conferir:
   SELECT action, kind, record_id, actor_id, occurred_at FROM public.crm_audit_log ORDER BY occurred_at DESC LIMIT 20;
4. Vendedor não deve conseguir consultar logs via API. Admin deve conseguir visualizar.
5. Instalar em produção apenas após testes. A auditoria não é retroativa.

## Etapa 5 — critérios de aprovação
- Pesquisa por código/nome/CNPJ somente depois de login.
- Cliente 360° mostra compras e atividades sem alterar nada.
- Avisos de follow-ups vencidos têm datas corretas.
- Comparativos refletem as vendas da base selecionada.
- Personalização persiste após Ctrl+Shift+R em cada navegador.
- Indicador de sincronização não esconde erro de conflito.
- Administrador mantém Excel / Backup, Vendedor não.
- Testar operações de dois usuários simultâneos com registros fictícios.
- Testar desktop, celular e tema escuro.
- Confirmar plano de retorno.

## Publicação e retorno
- A branch V39 não deve afetar main antes da aprovação.
- Reverter o commit no GitHub é suficiente para reverter a INTERFACE, não o banco.
- A migração de auditoria acrescenta tabela e gatilho; NÃO execute DROP TABLE para tentar corrigir problemas e não reinicie a base.
- Em falhas de dados, avaliar e recuperar a partir de um backup completo validado.
