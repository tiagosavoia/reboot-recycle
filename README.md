# Reboot Recycle

Aplicação web responsiva para conectar moradores, comunidade e cooperativa no agendamento e acompanhamento da coleta de resíduos eletrônicos.

O desenvolvimento toma como referência o documento **Atividades Extensionistas III — Tecnologia Aplicada à Inclusão Digital — Análise** e as telas do protótipo Figma fornecidas pela equipe.

## Tecnologias

- Python 3.10+
- FastAPI
- SQLAlchemy
- SQLite para execução local
- PostgreSQL configurável por variável de ambiente
- HTML, CSS e JavaScript
- PWA (manifesto e service worker)

## Executar no Windows

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --reload
```

Acesse `http://127.0.0.1:8000`. A documentação da API fica em `http://127.0.0.1:8000/docs`.

## Primeiro acesso administrativo

Por padrão, a aplicação cria um administrador local:

- E-mail: `admin@rebootrecycle.com`
- Senha: `Admin@123`

Altere as credenciais antes de qualquer publicação. É possível definir `ADMIN_EMAIL` e `ADMIN_PASSWORD` no ambiente antes de iniciar a aplicação.

## Banco de dados

Por padrão, o projeto usa SQLite para facilitar a execução local. Para PostgreSQL, instale também o driver:

```bash
pip install psycopg[binary]
```

Configure `DATABASE_URL`, por exemplo:

```text
postgresql+psycopg://usuario:senha@localhost:5432/reboot_recycle
```

As tabelas são criadas automaticamente na inicialização.

## Recuperação de senha por e-mail

Configure no ambiente as variáveis `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` e `APP_PUBLIC_URL`. Sem SMTP, o fluxo de recuperação fica disponível em modo de desenvolvimento e retorna um token para teste local. Não use esse modo em produção.

## Perfis

- **Cidadão:** cadastro, login, agendamento, cancelamento, histórico e consulta das atualizações.
- **Cooperativa:** visualização das coletas e atualização dos status.
- **Administrador:** gestão de usuários, criação de acesso da cooperativa, definição de datas disponíveis e relatório gerencial.

O cadastro público cria somente contas de cidadão. O administrador pode criar o acesso da cooperativa pela área de gestão.

## Requisitos contemplados

| Requisito do documento | Implementação |
|---|---|
| RF01 — Cadastro e acesso | Cadastro por nome, e-mail, telefone, CEP, endereço e senha; login por e-mail e senha; recuperação de senha. |
| RF02 — Agendamento de coleta | Calendário consulta datas que a cooperativa marcou como disponíveis. |
| RF03 — Registro de itens | Materiais, quantidades e observações. |
| RF04 — Informações educativas | Tela Sobre com conteúdo de conscientização e ODS 12 e 13. |
| RF05 — Notificações de status | Histórico de alterações de status consultável pelo cidadão. |
| RF06 — Histórico de descartes | Listagem dos agendamentos do cidadão. |
| RF07 — Cancelamento de coleta | Cancelamento de agendamento ainda não iniciado. |
| RF08 — Gestão de coletas pela cooperativa | Consulta e atualização do status das coletas. |
| RF09 — Administração e relatórios | Consulta de usuários, criação de acesso da cooperativa e relatório gerencial. |
| RNF01 — Segurança | Hash Argon2 para senhas, sessão com token e controle de perfil. |
| RNF02 — Compatibilidade | Interface responsiva e estrutura PWA para dispositivos móveis. |
| RNF03 — Desempenho | Interface leve, sem framework JavaScript pesado. |
| RNF04 — Usabilidade | Fluxos diretos, rótulos claros, campos grandes e contraste de cores. |
| RNF05 — Baixo custo | FastAPI e possibilidade de execução local com SQLite. |
| RNF06 — Manutenibilidade | Código separado entre API, interface, estilos e scripts; versionamento Git. |

## Datas de coleta

O calendário não presume que todos os sábados sejam dias de coleta. O administrador ou a cooperativa cadastra as datas efetivamente disponíveis, respeitando o requisito RF02 do documento.

## Estrutura do projeto

```text
reboot-recycle/
├── app.py
├── requirements.txt
├── .env.example
├── .gitignore
├── README.md
└── static/
    ├── index.html
    ├── styles.css
    ├── app.js
    ├── img/
    │   ├── logo.svg   (troque por logo.png para usar a arte do Figma)
    │   └── bin.svg    (troque por bin.png para usar a lixeira do Figma)
    ├── manifest.webmanifest
    └── service-worker.js
```

## Publicar no GitHub

Crie um repositório vazio no GitHub. No terminal, dentro da pasta do projeto:

```bash
git init
git add .
git commit -m "feat: implementar aplicação Reboot Recycle"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/reboot-recycle.git
git push -u origin main
```

Substitua `SEU-USUARIO` pelo seu usuário do GitHub.

## Antes de colocar em produção

- Configure PostgreSQL e as variáveis de ambiente.
- Troque a senha inicial do administrador.
- Configure SMTP para recuperação de senha.
- Publique com HTTPS e um servidor ASGI adequado.
- Faça testes de segurança, acessibilidade e usabilidade com usuários.
- Configure backups e política de retenção de dados.
- Avalie a integração com geolocalização para otimizar rotas de coleta, conforme sugestão de trabalhos futuros da Atividade Extensionista III.

## Licença

Este repositório utiliza a licença MIT. Consulte o arquivo `LICENSE`.
