package com.wxn.backend.fila.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.wxn.backend.fila.dominio.Atendente;

import jakarta.persistence.EntityManager;

/**
 * Popula atendentes na primeira execução para que a equipe humana possa
 * testar os encaminhamentos sem cadastro manual. Só roda com o banco vazio e pode
 * ser desligado com WXN_DADOS_DEMO=false.
 */
@Component
@ConditionalOnProperty(name = "wxn.dados-demo", havingValue = "true", matchIfMissing = true)
public class DadosDemonstracao implements ApplicationRunner {

	private final EntityManager em;
	private final TransactionTemplate transacao;

	public DadosDemonstracao(EntityManager em, TransactionTemplate transacao) {
		this.em = em;
		this.transacao = transacao;
	}

	@Override
	public void run(ApplicationArguments args) {
		transacao.executeWithoutResult(status -> {
			if (em.createQuery("select count(a) from Atendente a", Long.class).getSingleResult() > 0) {
				return;
			}
			criarDados();
		});
	}

	private void criarDados() {
		persistir(new Atendente("Ana Lima", "ana.lima@wxn.com", "Suporte"));
		persistir(new Atendente("Bruno Reis", "bruno.reis@wxn.com", "Financeiro"));
		persistir(new Atendente("Carla Mendes", "carla.mendes@wxn.com", "Retenção"));
	}

	private <T> T persistir(T entidade) {
		em.persist(entidade);
		return entidade;
	}

}
