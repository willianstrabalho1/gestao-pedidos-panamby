# V40 — Limpeza Segura exclusiva para Administrador

## Status
**Preparado no GitHub, NÃO publicado na branch principal e NÃO instalado no Supabase.**
Não executei nenhuma limpeza. Abrir este arquivo ou navegar na interface NÃO apaga dados.

## O que muda
- Substitui o botão inerte **Limpar tudo** por **Limpeza segura** em Excel / Backup.
- Somente o Administrador pode abrir a função.
- Não há opção "apagar tudo" de uma vez.
- Permite selecionar UMA categoria: `vendas`, `apuracao` (linhas e metas), `followups`, `pipelineStages` ou `clientes`.
- A consulta retorna contagem real, assinatura do conteúdo e frase de confirmação.
- O botão de exclusão fica BLOQUEADO até gerar backup JSON atual, selecionar o arquivo para conferir e assinalar a confirmação.
- Clientes não podem ser removidos se existirem registros relacionados de vendas, atividades ou pipeline.
- A execução no servidor confere perfil Administrador, contagem, assinatura, confirmação e impede escrita concorrente durante a exclusão.
- Após concluir, o sistema recarrega os dados do Supabase.

## Antes de ativar
1. Faça um backup COMPLETO do PostgreSQL, incluindo esquema, dados, RLS e funções; **teste a restauração em ambiente separado**.
2. Faça também um backup JSON em Excel / Backup e guarde a cópia fora do navegador.
3. Atenção: o botão "Importar backup inicial" existente no CRM **não restaura automaticamente uma exclusão parcial** quando o banco já tem dados.
4. Teste em projeto Supabase de homologação com dados fictícios e com contas fictícias de Administrador e Vendedor.
5. No ambiente de teste, instale o SQL `supabase/02_limpeza_segura_admin_v40.sql` com uma conta de administração. Ele apenas cria as duas funções; não chama exclusão automaticamente.
6. Configure a mesma interface no ambiente de teste; confirme que a prévia e o backup funcionam.
7. Tente consultar e excluir com Vendedor: deve falhar por falta de permissão no servidor.
8. Faça teste controlado com poucos registros fictícios e confira as contagens antes/depois. Confirme que outra categoria permaneceu intacta.
9. Teste que uma alteração concorrente invalida a assinatura e bloqueia a exclusão.
10. Confirme que a categoria Clientes não é apagada quando houver registros dependentes.
11. Após validação técnica, planeje publicação na produção em janela controlada, sem operações de limpeza automáticas.

## Segurança de execução
- O HTML sozinho não concede permissões: o SQL usa `is_crm_admin()` em cada chamada.
- A função de execução não aceita categoria inventada nem múltiplas categorias de uma vez.
- Não há `service_role` nem credencial privilegiada nos arquivos públicos.
- Consultar a prévia ou gerar backup NÃO exclui dados.
- A validação de JSON na interface confere formato, conteúdo e quantidade **da base carregada**. Não substitui backup do PostgreSQL nem prova a restauração.
- A execução administrativa tem efeitos permanentes. É necessária revisão de backup, impacto nas telas e plano de recuperação.
- Se uma exclusão falhar ou o navegador perder a conexão, confira o banco **antes de tentar novamente**.

## Arquivos
- `index.html`: botão, janela e dependências CSS/JS.
- `cleanup-v40.css`: estilos da janela.
- `cleanup-v40.js`: prévia, checagens de backup e confirmações.
- `multiuser.js`: métodos de prévia e execução pelo Supabase.
- `supabase/02_limpeza_segura_admin_v40.sql`: funções com autorização no servidor; **não executadas**.

## Publicação e retorno
- Revisar a solicitação de mudança antes de mesclar com `main`.
- Se necessário, reverter o commit do GitHub Pages para remover os controles de interface.
- **Não tente corrigir exclusão com novo clique, reset do projeto, DROP TABLE ou importação inicial sem diagnóstico.**
- Restaurar dados exige procedimento definido e testado para o estado atual do banco, incluindo registros de outros usuários.
